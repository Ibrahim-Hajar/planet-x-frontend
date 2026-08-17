document.addEventListener("DOMContentLoaded", async () => {
"use strict";
const $ = (s, p = document) => p.querySelector(s);

if (!PlanetX.requireAuth()) return;

const params = new URLSearchParams(location.search);
const otherId = params.get("user");
if (!otherId) { location.href = "messages.html"; return; }

let me = PlanetX.getUser();
try {
  const data = await PlanetX.apiFetch("/api/me");
  me = data.user;
  PlanetX.setUser(me);
} catch (_) { /* نكمل بالنسخة المخزّنة محليًا لو فشل التحديث */ }

$("#backBtn")?.addEventListener("click", () => location.href = "messages.html");

let lastRenderedCount = 0;
let pollTimer = null;
let pendingMedia = null; // { dataUrl, type }

function bubbleHTML(m) {
  const mine = m.senderId === me.id;
  let mediaHTML = "";
  if (m.mediaType === "image") {
    mediaHTML = `<img class="chat-bubble-media" src="${m.mediaData}" alt="">`;
  } else if (m.mediaType === "video") {
    mediaHTML = `<video class="chat-bubble-media" src="${m.mediaData}" controls playsinline></video>`;
  }
  const textHTML = m.text ? `<span>${PlanetX.escapeHtml(m.text)}</span>` : "";
  return `
  <div class="chat-bubble-row ${mine ? "mine" : "theirs"}">
    <div class="chat-bubble ${mediaHTML ? "has-media" : ""}">
      ${mediaHTML}
      ${textHTML}
      <small>${new Date(m.createdAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}</small>
    </div>
  </div>`;
}

async function loadConversation(scroll = true) {
  const box = $("#chatMessages");
  try {
    const data = await PlanetX.apiFetch(`/api/messages/${otherId}`);
    $("#chatAvatar").src = data.user.avatar || "https://i.pravatar.cc/100?img=1";
    $("#chatName").textContent = data.user.fullName;

    if (data.messages.length !== lastRenderedCount) {
      box.innerHTML = data.messages.length
        ? data.messages.map(bubbleHTML).join("")
        : `<div class="empty-feed">لا توجد رسائل بعد. ابدأ المحادثة! 👋</div>`;
      lastRenderedCount = data.messages.length;
      if (scroll) box.scrollTop = box.scrollHeight;
    }
  } catch (err) {
    box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

/* ===== إرفاق صورة/فيديو ===== */

const mediaPreview = $("#mediaPreview");
const previewImg = $("#mediaPreviewImg");
const previewVideo = $("#mediaPreviewVideo");

$("#attachBtn")?.addEventListener("click", () => $("#mediaInput").click());

$("#mediaInput")?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    if (file.type.startsWith("image/")) {
      const dataUrl = await PlanetX.resizeImageFile(file, 1280, 0.85);
      pendingMedia = { dataUrl, type: "image" };
      previewImg.src = dataUrl; previewImg.hidden = false;
      previewVideo.hidden = true;
    } else if (file.type.startsWith("video/")) {
      const dataUrl = await PlanetX.readVideoFile(file, 8 * 1024 * 1024);
      pendingMedia = { dataUrl, type: "video" };
      previewVideo.src = dataUrl; previewVideo.hidden = false;
      previewImg.hidden = true;
    } else {
      alert("يرجى اختيار ملف صورة أو فيديو فقط.");
      return;
    }
    mediaPreview.hidden = false;
  } catch (err) {
    alert(err.message);
  } finally {
    e.target.value = "";
  }
});

$("#mediaPreviewRemove")?.addEventListener("click", () => {
  pendingMedia = null;
  mediaPreview.hidden = true;
  previewImg.src = ""; previewVideo.src = "";
});

/* ===== إرسال ===== */

$("#chatForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text && !pendingMedia) return;

  input.disabled = true;
  const submitBtn = $(".chat-send-btn");
  submitBtn.disabled = true;
  try {
    const body = { text };
    if (pendingMedia) body.media = pendingMedia;
    await PlanetX.apiFetch(`/api/messages/${otherId}`, { method: "POST", body: JSON.stringify(body) });
    input.value = "";
    pendingMedia = null;
    mediaPreview.hidden = true;
    previewImg.src = ""; previewVideo.src = "";
    await loadConversation();
  } catch (err) {
    alert(err.message);
  } finally {
    input.disabled = false;
    submitBtn.disabled = false;
    input.focus();
  }
});

// تحديث تلقائي كل 3 ثواني لمحاكاة محادثة حية
loadConversation();
pollTimer = setInterval(() => loadConversation(false), 3000);
window.addEventListener("beforeunload", () => clearInterval(pollTimer));
});
