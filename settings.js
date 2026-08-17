document.addEventListener("DOMContentLoaded", async () => {
"use strict";
const $ = (s, p = document) => p.querySelector(s);

if (!PlanetX.requireAuth()) return;

$("#backBtn")?.addEventListener("click", () => location.href = "index.html");

async function loadAccountInfo() {
  try {
    const data = await PlanetX.apiFetch("/api/me");
    PlanetX.setUser(data.user);
    $("#accountEmail").textContent = data.user.email;
    $("#accountCreated").textContent = new Date(data.user.createdAt).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
  } catch (err) {
    alert("تعذر تحميل بيانات الحساب: " + err.message);
  }
}
loadAccountInfo();

function passwordMessage(t, type) {
  const msg = $("#passwordMessage");
  msg.hidden = false; msg.textContent = t; msg.className = "auth-message " + type;
}

$("#changePasswordBtn")?.addEventListener("click", async () => {
  const currentPassword = $("#currentPassword").value;
  const newPassword = $("#newPassword").value;
  const confirmNewPassword = $("#confirmNewPassword").value;

  if (!currentPassword || !newPassword) return passwordMessage("يرجى تعبئة جميع الحقول.", "error");
  if (newPassword.length < 8) return passwordMessage("كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.", "error");
  if (newPassword !== confirmNewPassword) return passwordMessage("كلمتا المرور الجديدتان غير متطابقتين.", "error");

  const btn = $("#changePasswordBtn");
  btn.disabled = true;
  try {
    await PlanetX.apiFetch("/api/password", { method: "PUT", body: JSON.stringify({ currentPassword, newPassword }) });
    passwordMessage("✅ تم تغيير كلمة المرور بنجاح.", "success");
    $("#currentPassword").value = ""; $("#newPassword").value = ""; $("#confirmNewPassword").value = "";
  } catch (err) {
    passwordMessage(err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

$("#logoutBtn")?.addEventListener("click", () => {
  if (confirm("هل تريد تسجيل الخروج فعلاً؟")) {
    PlanetX.clearAuth();
    location.href = "login.html";
  }
});
});
