document.addEventListener("DOMContentLoaded", async () => {
"use strict";
const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];

if (!PlanetX.requireAuth()) return;

let me = null;

$("#backBtn")?.addEventListener("click", () => location.href = "index.html");

function renderProfile(user) {
  const avatar = user.avatar || "https://i.pravatar.cc/200?img=12";
  $("#profileAvatar").src = avatar;
  $("#profileFullName").textContent = user.fullName;
  $("#profileUsername").textContent = "@" + user.username;
  $("#profileBio").textContent = user.bio && user.bio.trim() ? user.bio : "لا توجد نبذة بعد.";
  $("#editFullName").value = user.fullName;
  $("#editUsername").value = user.username;
  $("#editBio").value = user.bio || "";
}

async function loadMe() {
  try {
    const data = await PlanetX.apiFetch("/api/me");
    me = data.user;
    PlanetX.setUser(me);
    renderProfile(me);
    loadFriendsCount();
    loadMyPosts();
  } catch (err) {
    alert("تعذر تحميل الملف الشخصي: " + err.message);
  }
}

async function loadFriendsCount() {
  try {
    const data = await PlanetX.apiFetch("/api/friends");
    $("#statFriends").textContent = data.friends.length;
  } catch (_) {}
}

/* ===== تبديل وضع التعديل ===== */

const editCard = $("#editCard");
const avatarEditBtn = $("#avatarEditBtn");
let editing = false;

$("#editToggleBtn")?.addEventListener("click", () => {
  editing = !editing;
  editCard.hidden = !editing;
  avatarEditBtn.hidden = !editing;
  $("#editToggleBtn").innerHTML = editing ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-pen"></i>';
  if (editing) editCard.scrollIntoView({ behavior: "smooth", block: "center" });
});

/* ===== حفظ التعديلات النصية ===== */

function editMessage(t, type) {
  const msg = $("#editMessage");
  msg.hidden = false; msg.textContent = t; msg.className = "auth-message " + type;
}

$("#saveProfileBtn")?.addEventListener("click", async () => {
  const fullName = $("#editFullName").value.trim();
  const username = $("#editUsername").value.trim();
  const bio = $("#editBio").value.trim();

  if (!fullName) return editMessage("الاسم الكامل مطلوب.", "error");
  if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) return editMessage("اسم المستخدم يجب أن يكون أحرف إنجليزية/أرقام/_ فقط (3-30).", "error");

  const btn = $("#saveProfileBtn");
  btn.disabled = true;
  try {
    const data = await PlanetX.apiFetch("/api/profile", { method: "PUT", body: JSON.stringify({ fullName, username, bio }) });
    me = data.user;
    PlanetX.setUser(me);
    renderProfile(me);
    editMessage("✅ تم حفظ التعديلات.", "success");
  } catch (err) {
    editMessage(err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

/* ===== تغيير الصورة ===== */

avatarEditBtn?.addEventListener("click", () => $("#avatarInput").click());

$("#avatarInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) return alert("يرجى اختيار ملف صورة صالح.");

  try {
    const dataUrl = await PlanetX.resizeImageFile(file);
    $("#profileAvatar").src = dataUrl; // معاينة فورية
    const res = await PlanetX.apiFetch("/api/avatar", { method: "PUT", body: JSON.stringify({ avatar: dataUrl }) });
    me = res.user;
    PlanetX.setUser(me);
  } catch (err) {
    alert("تعذر تحديث الصورة: " + err.message);
  }
});

/* ===== منشوراتي ===== */

function postCardHTML(p) {
  return `
  <article class="post-card" data-id="${p.id}">
   <div class="post-header">
     <div class="post-user">
       <img class="post-avatar" src="${PlanetX.escapeHtml(p.user.avatar || "https://i.pravatar.cc/100?img=12")}" alt="">
       <div><div class="username">${PlanetX.escapeHtml(p.user.fullName)}</div><div class="post-time">${PlanetX.timeAgo(p.createdAt)}</div></div>
     </div>
     <button class="more-btn delete-post-btn" aria-label="حذف"><i class="fa-solid fa-trash"></i></button>
   </div>
   <div class="post-text">${PlanetX.escapeHtml(p.text)}</div>
   <div class="post-stats"><div class="reactions"><span>💜</span><b>${p.likes || 0}</b></div><div class="stats-text"><span>${p.comments || 0} تعليق</span></div></div>
  </article>`;
}

async function loadMyPosts() {
  const box = $("#profileFeed");
  try {
    const data = await PlanetX.apiFetch(`/api/posts/user/${me.id}`);
    $("#statPosts").textContent = data.posts.length;
    box.innerHTML = data.posts.length
      ? data.posts.map(postCardHTML).join("")
      : `<div class="empty-feed">لم تنشر شيئًا بعد.</div>`;

    $$(".delete-post-btn", box).forEach(btn => btn.onclick = async () => {
      const card = btn.closest(".post-card");
      if (!confirm("حذف هذا المنشور نهائيًا؟")) return;
      try {
        await PlanetX.apiFetch(`/api/posts/${card.dataset.id}`, { method: "DELETE" });
        card.remove();
        $("#statPosts").textContent = Math.max(0, +$("#statPosts").textContent - 1);
      } catch (err) { alert(err.message); }
    });
  } catch (err) {
    box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

loadMe();
});
