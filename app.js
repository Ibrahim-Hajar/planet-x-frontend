// ============================================================
// Planet X - app.js
// Router + منطق كل الواجهات (SPA حقيقي بدون إعادة تحميل)
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
"use strict";

if (!PlanetX.requireAuth()) return;

const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];

let me = PlanetX.getUser();
let activeCleanup = null; // دالة تنظيف تُستدعى قبل مغادرة أي واجهة (مثل إيقاف مؤقت المحادثة)

/* ======================================================
   دالة مساعدة لرفع الملفات إلى Cloudinary
====================================================== */

async function uploadFileToCloudinary(file) {
  const token = PlanetX.getToken ? PlanetX.getToken() : localStorage.getItem("token");
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/upload", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`
    },
    body: formData
  });

  const data = await response.json();

  if (data.status === "success") {
    return {
      url: data.url,
      resourceType: data.resourceType
    };
  } else {
    throw new Error(data.message || "فشل رفع الملف");
  }
}

/* ======================================================
   ROUTER
====================================================== */

const routes = [
  { pattern: /^\/$/, view: "home" },
  { pattern: /^\/profile\/(\d+)$/, view: "profile", param: "userId" },
  { pattern: /^\/profile$/, view: "profile" },
  { pattern: /^\/messages$/, view: "messages" },
  { pattern: /^\/messages\/(\d+)$/, view: "chat", param: "userId" }
];

function matchRoute(path) {
  for (const r of routes) {
    const m = path.match(r.pattern);
    if (m) return { view: r.view, param: r.param ? m[1] : null };
  }
  return { view: "home", param: null };
}

function navigate(path, { replace = false } = {}) {
  if (location.pathname === path && !replace) { render(path); return; }
  if (replace) history.replaceState({ path }, "", path);
  else history.pushState({ path }, "", path);
  render(path);
}

window.addEventListener("popstate", () => render(location.pathname));

function setActiveNav(view) {
  $$(".nav-item").forEach(x => x.classList.remove("active"));
  if (view === "home") $('.nav-item[data-nav="home"]')?.classList.add("active");
  if (view === "profile") $('.nav-item[data-nav="profile"]')?.classList.add("active");
}

function showHeader(kind) {
  $("#homeHeader").hidden = kind !== "home";
  $("#subHeader").hidden = kind !== "sub";
  $("#chatHeader").hidden = kind !== "chat";
}

function render(path) {
  if (typeof activeCleanup === "function") { activeCleanup(); activeCleanup = null; }
  closeDrawer(); closeSearch(); closeRequests();

  const { view, param } = matchRoute(path);

  $$("[data-view]").forEach(sec => sec.hidden = true);
  const target = $(`[data-view="${view}"]`);
  if (target) target.hidden = false;

  setActiveNav(view);
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });

  if (view === "home") {
    showHeader("home");
    initHome();
  } else if (view === "profile") {
    showHeader("sub");
    $("#subHeaderTitle").textContent = "الملف الشخصي";
    initProfile(param ? parseInt(param, 10) : (me ? me.id : null));
  } else if (view === "messages") {
    showHeader("sub");
    $("#subHeaderTitle").textContent = "الرسائل";
    $("#subHeaderAction").hidden = true;
    initMessages();
  } else if (view === "chat") {
    showHeader("chat");
    initChat(parseInt(param, 10));
  }
}

$("#subBackBtn")?.addEventListener("click", () => {
  const { view } = matchRoute(location.pathname);
  navigate(view === "profile" ? "/" : "/");
});
$("#chatBackBtn")?.addEventListener("click", () => navigate("/messages"));

/* ======================================================
   بيانات المستخدم الحالي (تُحمّل مرة واحدة)
====================================================== */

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

async function refreshMe() {
  try {
    const data = await PlanetX.apiFetch("/api/me");
    me = data.user;
    PlanetX.setUser(me);
    applyMeToUI();
  } catch (err) {
    console.error("تعذر تحميل بيانات المستخدم:", err);
  }
}

/* ======================================================
   VIEW: الرئيسية
====================================================== */

function postMediaHTML(p) {
  if (p.mediaType === "image" && p.mediaData) return `<img class="post-media" src="${p.mediaData}" alt="">`;
  if (p.mediaType === "video" && p.mediaData) return `<video class="post-media" src="${p.mediaData}" controls playsinline></video>`;
  return "";
}

function postCardHTML(p) {
  const avatar = p.user.avatar || "https://i.pravatar.cc/100?img=12";
  const canDelete = me && p.user.id === me.id;
  return `
  <article class="post-card" data-id="${p.id}">
   <div class="post-header">
     <div class="post-user" data-user-id="${p.user.id}">
       <img class="post-avatar" src="${PlanetX.escapeHtml(avatar)}" alt="">
       <div>
         <div class="username">${PlanetX.escapeHtml(p.user.fullName)}</div>
         <div class="post-time"><span>${PlanetX.timeAgo(p.createdAt)}</span><i class="fa-solid fa-earth-americas"></i></div>
       </div>
     </div>
     ${canDelete ? `<button class="more-btn delete-post-btn" aria-label="حذف"><i class="fa-solid fa-trash"></i></button>` : `<span></span>`}
   </div>
   <div class="post-text">${PlanetX.escapeHtml(p.text)}</div>
   ${postMediaHTML(p)}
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
    bindPostEvents(feed);
  } catch (err) {
    feed.innerHTML = `<div class="empty-feed">تعذر تحميل المنشورات: ${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

function bindPostEvents(scope) {
  $$(".post-user", scope).forEach(el => el.onclick = () => navigate("/profile/" + el.dataset.userId));

  $$(".like-btn", scope).forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const id = card.dataset.id;
    try {
      const res = await PlanetX.apiFetch(`/api/posts/${id}/like`, { method: "POST" });
      const liked = res.liked !== undefined ? res.liked : !btn.classList.contains("liked");
      btn.classList.toggle("liked", liked);
      btn.querySelector("i").className = liked ? "fa-solid fa-heart" : "fa-regular fa-heart";
      card.querySelector(".reactions b").textContent = res.likes;
    } catch (err) { alert(err.message); }
  });

  $$(".comment-btn", scope).forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const id = card.dataset.id;
    const text = prompt("💬 اكتب تعليقك:");
    if (!text || !text.trim()) return;
    try {
      const res = await PlanetX.apiFetch(`/api/posts/${id}/comments`, { method: "POST", body: JSON.stringify({ text: text.trim() }) });
      card.querySelector(".stats-text span").textContent = res.comments + " تعليق";
    } catch (err) { alert(err.message); }
  });

  $$(".share-btn", scope).forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const text = card.querySelector(".post-text").textContent;
    if (navigator.share) { try { await navigator.share({ title: "Planet X", text }); } catch (_) {} }
    else alert("🚀 تم تجهيز المنشور للمشاركة!");
  });

  $$(".delete-post-btn", scope).forEach(btn => btn.onclick = async () => {
    const card = btn.closest(".post-card");
    const id = card.dataset.id;
    if (!confirm("هل تريد حذف هذا المنشور نهائيًا؟")) return;
    try {
      await PlanetX.apiFetch(`/api/posts/${id}`, { method: "DELETE" });
      card.remove();
    } catch (err) { alert(err.message); }
  });
}

async function loadFriendsRow() {
  const row = $("#friendsRow");
  if (!row) return;
  try {
    const data = await PlanetX.apiFetch("/api/friends");
    $$(".story:not(#createStory)", row).forEach(el => el.remove());
    data.friends.forEach(f => {
      const el = document.createElement("div");
      el.className = "story";
      el.innerHTML = `<div class="story-image"><img src="${PlanetX.escapeHtml(f.avatar || "https://i.pravatar.cc/150?img=1")}" alt=""></div><span>${PlanetX.escapeHtml(f.fullName)}</span>`;
      el.addEventListener("click", () => navigate("/profile/" + f.id));
      row.appendChild(el);
    });
  } catch (err) { console.error("تعذر تحميل الأصدقاء:", err); }
}

async function loadFriendRequestsBanner() {
  try {
    const data = await PlanetX.apiFetch("/api/friends/requests");
    const banner = $("#friendRequestsBanner");
    if (!banner) return;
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

async function loadUnreadMessagesBadge() {
  try {
    const data = await PlanetX.apiFetch("/api/notifications/unread-count");
    const btn = $(".message-btn");
    if (!btn) return;
    let dot = $(".message-btn .notification-dot");
    if (data.count > 0) {
      if (!dot) { dot = document.createElement("b"); dot.className = "notification-dot"; btn.appendChild(dot); }
      dot.textContent = data.count;
    } else if (dot) { dot.remove(); }
  } catch (err) { /* صامت */ }
}

let homeLoaded = false;
function initHome() {
  refreshMe();
  loadFeed();
  loadFriendsRow();
  loadFriendRequestsBanner();
  loadUnreadMessagesBadge();
  homeLoaded = true;
}

/* ======================================================
   Composer (منشور جديد: نص/شعور/صورة/فيديو/رابط)
====================================================== */

const FEELINGS = [
  { emoji: "😊", label: "سعيد" }, { emoji: "😍", label: "معجب" }, { emoji: "😢", label: "حزين" },
  { emoji: "😡", label: "غاضب" }, { emoji: "🥳", label: "احتفال" }, { emoji: "🤔", label: "متأمل" },
  { emoji: "😴", label: "متعب" }, { emoji: "🙏", label: "ممتن" }
];

let composerFile = null; // الاحتفاظ بالملف لرفعه عند الإرسال
let composerMediaPreviewType = null;
let composerFeelingText = "";

function renderFeelingPicker() {
  const box = $("#composerFeelingPicker");
  box.innerHTML = FEELINGS.map(f => `<button type="button" class="feeling-option" data-emoji="${f.emoji}" data-label="${f.label}">${f.emoji} ${f.label}</button>`).join("");
  $$(".feeling-option", box).forEach(btn => btn.onclick = () => {
    composerFeelingText = `يشعر بـ ${btn.dataset.emoji} ${btn.dataset.label}`;
    $("#composerFeeling").hidden = false;
    $("#composerFeeling").textContent = composerFeelingText;
    box.hidden = true;
  });
}
renderFeelingPicker();

function openComposer() {
  $("#composerText").value = "";
  $("#composerFeeling").hidden = true; $("#composerFeeling").textContent = "";
  $("#composerFeelingPicker").hidden = true;
  $("#composerMediaPreview").hidden = true;
  $("#composerImg").hidden = true; $("#composerImg").src = "";
  $("#composerVideo").hidden = true; $("#composerVideo").src = "";
  $("#composerMessage").hidden = true;
  composerFile = null; composerMediaPreviewType = null; composerFeelingText = "";
  $("#composerModal").classList.add("active");
  setTimeout(() => $("#composerText").focus(), 150);
}
function closeComposer() { $("#composerModal").classList.remove("active"); }

$("#createPostButton")?.addEventListener("click", openComposer);
$("#postInput")?.addEventListener("click", openComposer);
$("#mainCreateButton")?.addEventListener("click", openComposer);
$("#toolFeeling")?.addEventListener("click", openComposer);
$("#toolImage")?.addEventListener("click", openComposer);
$("#toolVideo")?.addEventListener("click", openComposer);
$("#toolLink")?.addEventListener("click", openComposer);
$("#composerClose")?.addEventListener("click", closeComposer);
$("#composerModal")?.addEventListener("click", e => { if (e.target === $("#composerModal")) closeComposer(); });

$("#composerFeelingBtn")?.addEventListener("click", () => {
  $("#composerFeelingPicker").hidden = !$("#composerFeelingPicker").hidden;
});
$("#composerImageBtn")?.addEventListener("click", () => $("#composerImageInput").click());
$("#composerVideoBtn")?.addEventListener("click", () => $("#composerVideoInput").click());
$("#composerLinkBtn")?.addEventListener("click", () => {
  const url = prompt("ألصق الرابط هنا:");
  if (!url || !url.trim()) return;
  const ta = $("#composerText");
  ta.value = (ta.value ? ta.value + "\n" : "") + "🔗 " + url.trim();
});

$("#composerImageInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    composerFile = file;
    composerMediaPreviewType = "image";
    const objectUrl = URL.createObjectURL(file);
    $("#composerImg").src = objectUrl; $("#composerImg").hidden = false;
    $("#composerVideo").hidden = true;
    $("#composerMediaPreview").hidden = false;
  } catch (err) { alert(err.message); }
  finally { e.target.value = ""; }
});
$("#composerVideoInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    composerFile = file;
    composerMediaPreviewType = "video";
    const objectUrl = URL.createObjectURL(file);
    $("#composerVideo").src = objectUrl; $("#composerVideo").hidden = false;
    $("#composerImg").hidden = true;
    $("#composerMediaPreview").hidden = false;
  } catch (err) { alert(err.message); }
  finally { e.target.value = ""; }
});
$("#composerMediaRemove")?.addEventListener("click", () => {
  composerFile = null;
  composerMediaPreviewType = null;
  $("#composerMediaPreview").hidden = true;
  $("#composerImg").src = ""; $("#composerVideo").src = "";
});

$("#composerSubmit")?.addEventListener("click", async () => {
  let text = $("#composerText").value.trim();
  if (composerFeelingText) text = text ? text + "\n" + composerFeelingText : composerFeelingText;
  if (!text && !composerFile) {
    $("#composerMessage").hidden = false; $("#composerMessage").className = "auth-message error";
    $("#composerMessage").textContent = "اكتب شيئًا أو أرفق صورة/فيديو أولاً.";
    return;
  }
  const btn = $("#composerSubmit");
  btn.disabled = true;
  try {
    let media = null;
    if (composerFile) {
      const uploadResult = await uploadFileToCloudinary(composerFile);
      if (uploadResult) {
        media = {
          dataUrl: uploadResult.url,
          type: composerMediaPreviewType || (uploadResult.resourceType === "video" ? "video" : "image")
        };
      }
    }
    const body = { text };
    if (media) body.media = media;
    await PlanetX.apiFetch("/api/posts", { method: "POST", body: JSON.stringify(body) });
    closeComposer();
    if (matchRoute(location.pathname).view === "home") loadFeed();
    else navigate("/");
  } catch (err) {
    $("#composerMessage").hidden = false; $("#composerMessage").className = "auth-message error";
    $("#composerMessage").textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

/* ======================================================
   VIEW: الملف الشخصي (خاص بي أو بشخص آخر)
====================================================== */

function friendActionButton(status, userId) {
  if (status === "self") return "";
  if (status === "friends") return `<button class="sri-btn profile-message-btn" data-uid="${userId}">مراسلة</button>`;
  if (status === "pending_sent") return `<button class="sri-btn" disabled>تم إرسال الطلب</button>`;
  if (status === "pending_received") return `<button class="sri-btn profile-accept-btn" data-uid="${userId}">قبول الطلب</button>`;
  return `<button class="sri-btn profile-add-btn" data-uid="${userId}">إضافة صديق</button>`;
}

function profilePostCardHTML(p, ownerId) {
  return `
  <article class="post-card" data-id="${p.id}">
   <div class="post-header">
     <div class="post-user">
       <img class="post-avatar" src="${PlanetX.escapeHtml(p.user.avatar || "https://i.pravatar.cc/100?img=12")}" alt="">
       <div><div class="username">${PlanetX.escapeHtml(p.user.fullName)}</div><div class="post-time">${PlanetX.timeAgo(p.createdAt)}</div></div>
     </div>
     ${me && ownerId === me.id ? `<button class="more-btn delete-post-btn" aria-label="حذف"><i class="fa-solid fa-trash"></i></button>` : `<span></span>`}
   </div>
   <div class="post-text">${PlanetX.escapeHtml(p.text)}</div>
   ${postMediaHTML(p)}
   <div class="post-stats"><div class="reactions"><span>💜</span><b>${p.likes || 0}</b></div><div class="stats-text"><span>${p.comments || 0} تعليق</span></div></div>
  </article>`;
}

async function initProfile(userId) {
  const editBtn = $("#subHeaderAction");
  const editCard = $("#editCard");
  const avatarEditBtn = $("#avatarEditBtn");
  const actionRow = $("#profileActionRow");
  editCard.hidden = true;
  editBtn.hidden = true;
  avatarEditBtn.hidden = true;
  actionRow.hidden = true;
  $("#profileFeed").innerHTML = `<div class="empty-feed">جارٍ التحميل...</div>`;

  const isSelf = me && userId === me.id;

  try {
    let user, postsCount, friendsCount, status;
    if (isSelf) {
      const data = await PlanetX.apiFetch("/api/me");
      me = data.user; PlanetX.setUser(me); applyMeToUI();
      user = me; status = "self";
      const fr = await PlanetX.apiFetch("/api/friends");
      friendsCount = fr.friends.length;
    } else {
      const data = await PlanetX.apiFetch(`/api/users/${userId}`);
      user = data.user; postsCount = data.postsCount; friendsCount = data.friendsCount; status = data.friendshipStatus;
    }

    $("#profileAvatar").src = user.avatar || "https://i.pravatar.cc/200?img=12";
    $("#profileFullName").textContent = user.fullName;
    $("#profileUsername").textContent = "@" + user.username;
    $("#profileBio").textContent = user.bio && user.bio.trim() ? user.bio : "لا توجد نبذة بعد.";
    $("#statFriends").textContent = friendsCount ?? 0;
    $("#profilePostsTitle").textContent = isSelf ? "منشوراتي" : "المنشورات";

    if (isSelf) {
      editBtn.hidden = false;
      editBtn.onclick = () => {
        const showing = !editCard.hidden;
        editCard.hidden = showing;
        avatarEditBtn.hidden = showing;
        editBtn.innerHTML = showing ? '<i class="fa-solid fa-pen"></i>' : '<i class="fa-solid fa-xmark"></i>';
      };
      $("#editFullName").value = user.fullName;
      $("#editUsername").value = user.username;
      $("#editBio").value = user.bio || "";
    } else {
      actionRow.hidden = false;
      actionRow.innerHTML = friendActionButton(status, userId);
      $(".profile-add-btn", actionRow)?.addEventListener("click", async (e) => {
        try { await PlanetX.apiFetch(`/api/friends/request/${userId}`, { method: "POST" }); initProfile(userId); }
        catch (err) { alert(err.message); }
      });
      $(".profile-accept-btn", actionRow)?.addEventListener("click", async () => {
        try { await PlanetX.apiFetch(`/api/friends/accept/${userId}`, { method: "POST" }); initProfile(userId); }
        catch (err) { alert(err.message); }
      });
      $(".profile-message-btn", actionRow)?.addEventListener("click", () => navigate("/messages/" + userId));
    }

    const postsData = await PlanetX.apiFetch(`/api/posts/user/${userId}`);
    $("#statPosts").textContent = postsData.posts.length;
    $("#profileFeed").innerHTML = postsData.posts.length
      ? postsData.posts.map(p => profilePostCardHTML(p, userId)).join("")
      : `<div class="empty-feed">لا توجد منشورات بعد.</div>`;

    $$(".delete-post-btn", $("#profileFeed")).forEach(btn => btn.onclick = async () => {
      const card = btn.closest(".post-card");
      if (!confirm("حذف هذا المنشور نهائيًا؟")) return;
      try {
        await PlanetX.apiFetch(`/api/posts/${card.dataset.id}`, { method: "DELETE" });
        card.remove();
        $("#statPosts").textContent = Math.max(0, +$("#statPosts").textContent - 1);
      } catch (err) { alert(err.message); }
    });
  } catch (err) {
    $("#profileFeed").innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

$("#saveProfileBtn")?.addEventListener("click", async () => {
  const fullName = $("#editFullName").value.trim();
  const username = $("#editUsername").value.trim();
  const bio = $("#editBio").value.trim();
  const msg = $("#editMessage");
  function editMessage(t, type) { msg.hidden = false; msg.textContent = t; msg.className = "auth-message " + type; }

  if (!fullName) return editMessage("الاسم الكامل مطلوب.", "error");
  if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) return editMessage("اسم المستخدم يجب أن يكون أحرف إنجليزية/أرقام/_ فقط (3-30).", "error");

  const btn = $("#saveProfileBtn");
  btn.disabled = true;
  try {
    const data = await PlanetX.apiFetch("/api/profile", { method: "PUT", body: JSON.stringify({ fullName, username, bio }) });
    me = data.user; PlanetX.setUser(me); applyMeToUI();
    $("#profileFullName").textContent = me.fullName;
    $("#profileUsername").textContent = "@" + me.username;
    $("#profileBio").textContent = me.bio || "لا توجد نبذة بعد.";
    editMessage("✅ تم حفظ التعديلات.", "success");
  } catch (err) {
    editMessage(err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

$("#avatarEditBtn")?.addEventListener("click", () => $("#avatarInput").click());
$("#avatarInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) return alert("يرجى اختيار ملف صورة صالح.");
  try {
    const uploadResult = await uploadFileToCloudinary(file);
    if (!uploadResult) return;
    const avatarUrl = uploadResult.url;
    $("#profileAvatar").src = avatarUrl;
    const res = await PlanetX.apiFetch("/api/avatar", { method: "PUT", body: JSON.stringify({ avatar: avatarUrl }) });
    me = res.user; PlanetX.setUser(me); applyMeToUI();
  } catch (err) { alert("تعذر تحديث الصورة: " + err.message); }
  finally { e.target.value = ""; }
});

/* ======================================================
   VIEW: الرسائل (قائمة المحادثات)
====================================================== */

function conversationHTML(c) {
  const avatar = c.user.avatar || "https://i.pravatar.cc/100?img=1";
  const preview = c.lastMessage ? (c.lastMessageMine ? "أنت: " : "") + c.lastMessage : "ابدأ المحادثة الآن";
  return `
  <button class="conversation-item" data-user-id="${c.user.id}">
    <img src="${PlanetX.escapeHtml(avatar)}" alt="">
    <div class="conv-info"><b>${PlanetX.escapeHtml(c.user.fullName)}</b><span>${PlanetX.escapeHtml(preview)}</span></div>
    <div class="conv-meta">
      ${c.lastMessageAt ? `<span class="conv-time">${PlanetX.timeAgo(c.lastMessageAt)}</span>` : ""}
      ${c.unread ? `<b class="conv-unread">${c.unread}</b>` : ""}
    </div>
  </button>`;
}

async function initMessages() {
  const box = $("#conversationsList");
  box.innerHTML = `<div class="empty-feed">جارٍ التحميل...</div>`;
  try {
    const data = await PlanetX.apiFetch("/api/conversations");
    if (!data.conversations.length) {
      box.innerHTML = `<div class="empty-feed">لا توجد محادثات بعد.<br>راسل أحد أصدقائك من صفحته أو من قائمة الأصدقاء.</div>`;
      return;
    }
    box.innerHTML = data.conversations.map(conversationHTML).join("");
    $$(".conversation-item", box).forEach(btn => btn.addEventListener("click", () => navigate("/messages/" + btn.dataset.userId)));
  } catch (err) {
    box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

/* ======================================================
   VIEW: محادثة
====================================================== */

function chatBubbleHTML(m) {
  const mine = m.senderId === me.id;
  let mediaHTML = "";
  if (m.mediaType === "image") mediaHTML = `<img class="chat-bubble-media" src="${m.mediaData}" alt="">`;
  else if (m.mediaType === "video") mediaHTML = `<video class="chat-bubble-media" src="${m.mediaData}" controls playsinline></video>`;
  const textHTML = m.text ? `<span>${PlanetX.escapeHtml(m.text)}</span>` : "";
  return `
  <div class="chat-bubble-row ${mine ? "mine" : "theirs"}">
    <div class="chat-bubble ${mediaHTML ? "has-media" : ""}">
      ${mediaHTML}${textHTML}
      <small>${new Date(m.createdAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}</small>
    </div>
  </div>`;
}

function initChat(otherId) {
  let lastRenderedCount = 0;
  let pendingFile = null;
  let pendingMediaType = null;

  async function loadConversation(scroll = true) {
    const box = $("#chatMessages");
    try {
      const data = await PlanetX.apiFetch(`/api/messages/${otherId}`);
      if (data.user) {
        $("#chatAvatar").src = data.user.avatar || "https://i.pravatar.cc/100?img=1";
        $("#chatName").textContent = data.user.fullName;
      }
      if (data.messages.length !== lastRenderedCount) {
        box.innerHTML = data.messages.length
          ? data.messages.map(chatBubbleHTML).join("")
          : `<div class="empty-feed">لا توجد رسائل بعد. ابدأ المحادثة! 👋</div>`;
        lastRenderedCount = data.messages.length;
        if (scroll) box.scrollTop = box.scrollHeight;
      }
    } catch (err) {
      box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
    }
  }

  PlanetX.apiFetch(`/api/users/${otherId}`).then(d => {
    $("#chatAvatar").src = d.user.avatar || "https://i.pravatar.cc/100?img=1";
    $("#chatName").textContent = d.user.fullName;
  }).catch(() => {});

  const mediaPreview = $("#mediaPreview");
  const previewImg = $("#mediaPreviewImg");
  const previewVideo = $("#mediaPreviewVideo");

  function attachHandler() { $("#chatMediaInput").click(); }
  async function mediaInputHandler(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      pendingFile = file;
      const objectUrl = URL.createObjectURL(file);
      if (file.type.startsWith("image/")) {
        pendingMediaType = "image";
        previewImg.src = objectUrl; previewImg.hidden = false; previewVideo.hidden = true;
      } else if (file.type.startsWith("video/")) {
        pendingMediaType = "video";
        previewVideo.src = objectUrl; previewVideo.hidden = false; previewImg.hidden = true;
      } else { alert("يرجى اختيار ملف صورة أو فيديو فقط."); return; }
      mediaPreview.hidden = false;
    } catch (err) { alert(err.message); }
    finally { e.target.value = ""; }
  }
  function removeMediaHandler() {
    pendingFile = null; pendingMediaType = null; mediaPreview.hidden = true; previewImg.src = ""; previewVideo.src = "";
  }
  async function submitHandler(e) {
    e.preventDefault();
    const input = $("#chatInput");
    const text = input.value.trim();
    if (!text && !pendingFile) return;
    input.disabled = true;
    const submitBtn = $(".chat-send-btn");
    submitBtn.disabled = true;
    try {
      let media = null;
      if (pendingFile) {
        const uploadResult = await uploadFileToCloudinary(pendingFile);
        if (uploadResult) {
          media = {
            dataUrl: uploadResult.url,
            type: pendingMediaType || (uploadResult.resourceType === "video" ? "video" : "image")
          };
        }
      }
      const body = { text };
      if (media) body.media = media;
      await PlanetX.apiFetch(`/api/messages/${otherId}`, { method: "POST", body: JSON.stringify(body) });
      input.value = "";
      pendingFile = null; pendingMediaType = null; mediaPreview.hidden = true; previewImg.src = ""; previewVideo.src = "";
      await loadConversation();
    } catch (err) { alert(err.message); }
    finally { input.disabled = false; submitBtn.disabled = false; input.focus(); }
  }

  $("#chatAttachBtn").addEventListener("click", attachHandler);
  $("#chatMediaInput").addEventListener("change", mediaInputHandler);
  $("#mediaPreviewRemove").addEventListener("click", removeMediaHandler);
  $("#chatForm").addEventListener("submit", submitHandler);

  loadConversation();
  const pollTimer = setInterval(() => loadConversation(false), 3000);

  activeCleanup = () => {
    clearInterval(pollTimer);
    $("#chatAttachBtn").removeEventListener("click", attachHandler);
    $("#chatMediaInput").removeEventListener("change", mediaInputHandler);
    $("#mediaPreviewRemove").removeEventListener("click", removeMediaHandler);
    $("#chatForm").removeEventListener("submit", submitHandler);
    mediaPreview.hidden = true; previewImg.src = ""; previewVideo.src = "";
  };
}

/* ======================================================
   البحث عن أصدقاء (Modal مشترك)
====================================================== */

const searchModal = $("#searchModal");
function openSearch() { searchModal.classList.add("active"); $("#searchInput").value = ""; $("#searchResults").innerHTML = ""; $("#searchInput").focus(); }
function closeSearch() { searchModal.classList.remove("active"); }

$("#createStory")?.addEventListener("click", openSearch);
$(".search-btn")?.addEventListener("click", openSearch);
$("#searchClose")?.addEventListener("click", closeSearch);
searchModal?.addEventListener("click", e => { if (e.target === searchModal) closeSearch(); });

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
            <div class="sri-info" data-open-profile="${u.id}"><b>${PlanetX.escapeHtml(u.fullName)}</b><span>@${PlanetX.escapeHtml(u.username)}</span></div>
            ${friendActionButton(u.friendship || "none", u.id)}
          </div>`).join("")
        : `<div class="empty-feed">لا توجد نتائج.</div>`;

      $$("[data-open-profile]", box).forEach(el => el.addEventListener("click", () => { closeSearch(); navigate("/profile/" + el.dataset.openProfile); }));
      $$(".profile-add-btn", box).forEach(btn => btn.onclick = async () => {
        try { await PlanetX.apiFetch(`/api/friends/request/${btn.dataset.uid}`, { method: "POST" }); btn.textContent = "تم الإرسال"; btn.disabled = true; }
        catch (err) { alert(err.message); }
      });
      $$(".profile-accept-btn", box).forEach(btn => btn.onclick = async () => {
        try {
          await PlanetX.apiFetch(`/api/friends/accept/${btn.dataset.uid}`, { method: "POST" });
          btn.textContent = "أصدقاء"; btn.disabled = true;
          loadFriendsRow(); loadFriendRequestsBanner();
        } catch (err) { alert(err.message); }
      });
      $$(".profile-message-btn", box).forEach(btn => btn.onclick = () => { closeSearch(); navigate("/messages/" + btn.dataset.uid); });
    } catch (err) {
      box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
    }
  }, 350);
});

/* ======================================================
   طلبات الصداقة (Modal مشترك)
====================================================== */

const requestsModal = $("#requestsModal");
function openRequests() { requestsModal.classList.add("active"); renderRequestsModal(); }
function closeRequests() { requestsModal.classList.remove("active"); }
$("#requestsClose")?.addEventListener("click", closeRequests);
requestsModal?.addEventListener("click", e => { if (e.target === requestsModal) closeRequests(); });
$("#friendRequestsOpen")?.addEventListener("click", openRequests);
$(".notification-nav")?.addEventListener("click", openRequests);

async function renderRequestsModal() {
  const box = $("#requestsResults");
  box.innerHTML = `<div class="empty-feed">جارٍ التحميل...</div>`;
  try {
    const data = await PlanetX.apiFetch("/api/friends/requests");
    box.innerHTML = data.requests.length
      ? data.requests.map(r => `
        <div class="search-result-item" data-user-id="${r.userId}">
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
      try { await PlanetX.apiFetch(`/api/friends/accept/${id}`, { method: "POST" }); item.remove(); loadFriendsRow(); loadFriendRequestsBanner(); }
      catch (err) { alert(err.message); }
    });
    $$(".reject-btn", box).forEach(btn => btn.onclick = async () => {
      const item = btn.closest(".search-result-item");
      const id = item.dataset.userId;
      try { await PlanetX.apiFetch(`/api/friends/reject/${id}`, { method: "POST" }); item.remove(); loadFriendRequestsBanner(); }
      catch (err) { alert(err.message); }
    });
  } catch (err) {
    box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

/* ======================================================
   الرسائل (زر الهيدر) والقائمة الجانبية
====================================================== */

$(".message-btn")?.addEventListener("click", () => navigate("/messages"));

const drawer = $("#sideDrawer"), overlay = $("#drawerOverlay");
function openDrawer() { drawer.classList.add("active"); overlay.classList.add("active"); document.body.classList.add("drawer-open"); }
function closeDrawer() { drawer.classList.remove("active"); overlay.classList.remove("active"); document.body.classList.remove("drawer-open"); }

$(".menu-btn")?.addEventListener("click", openDrawer);
$("#drawerClose")?.addEventListener("click", closeDrawer);
overlay?.addEventListener("click", closeDrawer);
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeDrawer(); closeSearch(); closeRequests(); } });

$('[data-drawer-nav="profile"]')?.addEventListener("click", () => { closeDrawer(); navigate("/profile"); });
$$(".drawer-link[data-drawer]").forEach(btn => btn.addEventListener("click", () => {
  const target = btn.dataset.drawer;
  closeDrawer();
  if (target === "groups") alert("👥 قسم المجموعات قيد البناء.");
  else if (target === "notifications") openRequests();
  else if (target === "settings") alert("⚙️ صفحة الإعدادات قيد البناء.");
}));

$("#drawerLogout")?.addEventListener("click", () => {
  closeDrawer();
  if (confirm("هل تريد تسجيل الخروج فعلاً؟")) {
    PlanetX.clearAuth();
    location.href = "login.html";
  }
});

/* ======================================================
   التنقل السفلي
====================================================== */

$$(".nav-item").forEach(item => item.addEventListener("click", () => {
  const n = item.dataset.nav;
  if (n === "home") {
    if (matchRoute(location.pathname).view === "home") { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    navigate("/"); return;
  }
  if (n === "profile") { navigate("/profile"); return; }
  if (n === "groups") { alert("👥 قسم المجموعات قيد البناء."); return; }
  if (n === "notifications") { openRequests(); return; }
}));

/* ======================================================
   بدء التشغيل
====================================================== */

if (!history.state) history.replaceState({ path: location.pathname }, "", location.pathname);
render(location.pathname);

});
