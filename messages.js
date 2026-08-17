document.addEventListener("DOMContentLoaded", async () => {
"use strict";
const $ = (s, p = document) => p.querySelector(s);

if (!PlanetX.requireAuth()) return;

$("#backBtn")?.addEventListener("click", () => location.href = "index.html");

function conversationHTML(c) {
  const avatar = c.user.avatar || "https://i.pravatar.cc/100?img=1";
  const preview = c.lastMessage
    ? (c.lastMessageMine ? "أنت: " : "") + c.lastMessage
    : "ابدأ المحادثة الآن";
  return `
  <button class="conversation-item" data-user-id="${c.user.id}">
    <img src="${PlanetX.escapeHtml(avatar)}" alt="">
    <div class="conv-info">
      <b>${PlanetX.escapeHtml(c.user.fullName)}</b>
      <span>${PlanetX.escapeHtml(preview)}</span>
    </div>
    <div class="conv-meta">
      ${c.lastMessageAt ? `<span class="conv-time">${PlanetX.timeAgo(c.lastMessageAt)}</span>` : ""}
      ${c.unread ? `<b class="conv-unread">${c.unread}</b>` : ""}
    </div>
  </button>`;
}

async function loadConversations() {
  const box = $("#conversationsList");
  try {
    const data = await PlanetX.apiFetch("/api/conversations");
    if (!data.conversations.length) {
      box.innerHTML = `
        <div class="empty-feed">
          لا توجد محادثات بعد.<br>
          راسل أحد أصدقائك من صفحته أو من قائمة الأصدقاء.
        </div>`;
      return;
    }
    box.innerHTML = data.conversations.map(conversationHTML).join("");
    box.querySelectorAll(".conversation-item").forEach(btn => {
      btn.addEventListener("click", () => {
        location.href = "chat.html?user=" + btn.dataset.userId;
      });
    });
  } catch (err) {
    box.innerHTML = `<div class="empty-feed">${PlanetX.escapeHtml(err.message)}</div>`;
  }
}

loadConversations();
});
