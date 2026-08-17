// ============================================================
// Planet X - common.js
// كل الصفحات تستدعي هذا الملف قبل أي سكربت آخر
// ============================================================

window.PLANET_X_API = "https://planet-x-backend.onrender.com";

const PlanetX = {
  API: window.PLANET_X_API,

  getToken() {
    return localStorage.getItem("planetXToken");
  },

  setToken(token) {
    localStorage.setItem("planetXToken", token);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem("planetXUser") || "null");
    } catch (_) {
      return null;
    }
  },

  setUser(user) {
    localStorage.setItem("planetXUser", JSON.stringify(user));
  },

  clearAuth() {
    localStorage.removeItem("planetXUser");
    localStorage.removeItem("planetXToken");
    localStorage.removeItem("planetXRemember");
    sessionStorage.removeItem("planetXSession");
  },

  // يوجّه لصفحة الدخول إذا ما فيه توكن، ويرجع false في هذه الحالة
  requireAuth() {
    if (!this.getToken()) {
      location.href = "login.html";
      return false;
    }
    return true;
  },

  // نداء API موحّد مع إرفاق التوكن ومعالجة انتهاء الجلسة
  async apiFetch(path, options = {}) {
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {}
    );
    const token = this.getToken();
    if (token) headers["Authorization"] = "Bearer " + token;

    let res;
    try {
      res = await fetch(this.API + path, { ...options, headers });
    } catch (networkErr) {
      throw new Error("تعذر الاتصال بالخادم. تأكد أن الخادم يعمل وأن لديك اتصال بالإنترنت.");
    }

    let data = {};
    try {
      data = await res.json();
    } catch (_) {
      data = {};
    }

    if (res.status === 401) {
      this.clearAuth();
      location.href = "login.html";
      throw new Error(data.message || "انتهت الجلسة، الرجاء تسجيل الدخول مجددًا.");
    }

    if (!res.ok) {
      throw new Error(data.message || `خطأ (${res.status}): الخادم لم يُرجع استجابة صحيحة. تأكد أن نسخة الخادم محدّثة.`);
    }

    return data;
  },

  escapeHtml(v) {
    return String(v).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[c]));
  },

  // وقت نسبي مبسّط بالعربي
  timeAgo(iso) {
    const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diff < 60) return "الآن";
    if (diff < 3600) return Math.floor(diff / 60) + " د";
    if (diff < 86400) return Math.floor(diff / 3600) + " س";
    if (diff < 2592000) return Math.floor(diff / 86400) + " يوم";
    return new Date(iso).toLocaleDateString("ar-EG");
  },

  // تصغير صورة قبل رفعها (تحويلها base64 مضغوطة بحجم معقول)
  resizeImageFile(file, maxSize = 480, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("تعذر قراءة الصورة."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("تعذر تحميل الصورة."));
        img.onload = () => {
          let { width, height } = img;
          if (width > height && width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  },

  // قراءة ملف فيديو كـ base64 مع التحقق من الحجم (بدون تصغير - الفيديو ما ينضغط بالمتصفح بسهولة)
  readVideoFile(file, maxBytes = 8 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      if (file.size > maxBytes) {
        reject(new Error(`الفيديو أكبر من ${Math.round(maxBytes / 1024 / 1024)} ميجا. اختر مقطعًا أقصر.`));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("تعذر قراءة الفيديو."));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }
};
