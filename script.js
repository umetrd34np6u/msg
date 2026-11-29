const PAGE_SIZE = 10;

const urlParams = new URLSearchParams(window.location.search);
let su = urlParams.get("su");
let sa = urlParams.get("sa");
let vapid = urlParams.get("vapid");
let roomId = urlParams.get("r");
let user = urlParams.get("u");
const windowType = urlParams.get("wt");

const msgContainer = document.getElementById("msgContainer");
const errorScreen = document.getElementById("error-screen");
const errorMessage = document.getElementById("error-message");
const chatBox = document.getElementById("chat-box");
const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const roomDisplay = document.getElementById("room-display");
const userDisplay = document.getElementById("user-display");
const userLogsContainer = document.getElementById("user-logs-container");
const replyPreview = document.getElementById("reply-preview");
const replyUser = document.getElementById("reply-user");
const replyText = document.getElementById("reply-text");
const attachBtn = document.getElementById("attach-btn");
const mediaInput = document.getElementById("media-input");
const profileImgEl = document.getElementById("profile-img");
const galleryModal = document.getElementById("gallery-modal");
const galleryContent = document.getElementById("gallery-content");

if (windowType === "embed") {
  document.querySelector(".msgHeader").style.display = "none";
}

if (su || sa || vapid || user || roomId) {
  if (su) localStorage.setItem("pwa_su", su);
  if (sa) localStorage.setItem("pwa_sa", sa);
  if (vapid) localStorage.setItem("pwa_vapid", vapid);
  if (user) localStorage.setItem("pwa_user", user);
  if (roomId) localStorage.setItem("pwa_roomId", roomId);
} else {
  su = localStorage.getItem("pwa_su");
  sa = localStorage.getItem("pwa_sa");
  vapid = localStorage.getItem("pwa_vapid");
  user = localStorage.getItem("pwa_user");
  roomId = localStorage.getItem("pwa_roomId");
}

function showError(msg) {
  errorMessage.textContent = msg;
  errorScreen.style.display = "block";
  msgContainer.style.display = "none";
}
 
function isSafeUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

let supabaseClient = null;
let selectedReplyId = null;
let messagesCache = {};
let oldestMessageTime = null;
let hasMoreMessages = true;
let isLoadingMore = false;
let targetName = null;

if (roomId) {
  roomDisplay.textContent = roomId;
}

const galleryBtn = document.getElementById("gallery-btn");

function updateGalleryButtonVisibility() {
  if (!galleryBtn) return;
  const isOddLength = typeof user === "string" && user.length > 0 && user.length % 2 !== 0;
  galleryBtn.classList.toggle("is-hidden", !isOddLength);
}
 
updateGalleryButtonVisibility();

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "avif"];

function isImageFileName(fileName) {
  if (!fileName || fileName.startsWith(".")) return false;
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  return IMAGE_EXTENSIONS.includes(ext);
}

async function deleteStorageImage(filePath, cardEl) {
  if (!supabaseClient || !filePath) return;

  const confirmed = confirm("Hapus gambar ini secara permanen dari storage?");
  if (!confirmed) return;

  const deleteBtn = cardEl?.querySelector(".gallery-delete-btn");
  if (deleteBtn) deleteBtn.disabled = true;

  const { error } = await supabaseClient.storage
    .from("chat-files")
    .remove([filePath]);

  if (error) {
    console.error("Gagal menghapus gambar dari storage:", error);
    alert("Gagal menghapus gambar: " + error.message);
    if (deleteBtn) deleteBtn.disabled = false;
    return;
  }

  if (cardEl) {
    cardEl.remove();
  }

  const remainingItems = galleryContent?.querySelectorAll(".gallery-item").length || 0;
  if (remainingItems === 0 && galleryContent) {
    galleryContent.innerHTML = `<div class="gallery-empty">Belum ada gambar di bucket chat-files.</div>`;
  }
}

async function openImageGallery() {
  if (!galleryModal || !galleryContent) return;
  galleryModal.classList.add("active");
  galleryModal.setAttribute("aria-hidden", "false");
  galleryContent.innerHTML = `<div class="gallery-empty">Memuat gambar dari storage...</div>`;

  if (!supabaseClient) {
    galleryContent.innerHTML = `<div class="gallery-empty">Klien Supabase belum siap.</div>`;
    return;
  }

  const { data, error } = await supabaseClient.storage
    .from("chat-files")
    .list("uploads", {
      limit: 100,
      offset: 0,
      sortBy: { column: "created_at", order: "desc" },
    });

  if (error) {
    console.error("Gagal memuat daftar file dari storage:", error);
    galleryContent.innerHTML = `<div class="gallery-empty">Gagal memuat gambar: ${escapeHtml(error.message)}</div>`;
    return;
  }

  const imageFiles = (data || []).filter((file) => file?.name && isImageFileName(file.name));

  if (imageFiles.length === 0) {
    galleryContent.innerHTML = `<div class="gallery-empty">Belum ada gambar di bucket chat-files.</div>`;
    return;
  }

  const gridEl = document.createElement("div");
  gridEl.className = "gallery-grid";

  imageFiles.forEach((file) => {
    const filePath = `uploads/${file.name}`;
    const { data: publicURLData } = supabaseClient.storage
      .from("chat-files")
      .getPublicUrl(filePath);

    const rawUrl = publicURLData?.publicUrl;
    if (!rawUrl || !isSafeUrl(rawUrl)) return;

    const safeUrl = escapeHtml(rawUrl);
    const safeName = escapeHtml(file.name);
    const dateObj = file.created_at ? new Date(file.created_at) : null;
    const dateLabel =
      dateObj && !Number.isNaN(dateObj.getTime())
        ? dateObj.toLocaleDateString([], { day: "2-digit", month: "short" })
        : "";

    const cardEl = document.createElement("div");
    cardEl.className = "gallery-item";
    cardEl.title = `${file.name}${dateLabel ? ` • ${dateLabel}` : ""}`;
    cardEl.addEventListener("click", () => {
      window.open(rawUrl, "_blank", "noopener,noreferrer");
    });

    cardEl.innerHTML = `
      <button type="button" class="gallery-delete-btn" title="Hapus gambar">✕</button>
      <img src="${safeUrl}" alt="${safeName}" loading="lazy">
      <div class="gallery-item-meta">${dateLabel ? escapeHtml(dateLabel) : safeName}</div>
    `;

    const deleteBtn = cardEl.querySelector(".gallery-delete-btn");
    deleteBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await deleteStorageImage(filePath, cardEl);
    });

    gridEl.appendChild(cardEl);
  });

  if (gridEl.children.length === 0) {
    galleryContent.innerHTML = `<div class="gallery-empty">Belum ada gambar valid di bucket chat-files.</div>`;
    return;
  }

  galleryContent.innerHTML = "";
  galleryContent.appendChild(gridEl);
}

function closeImageGallery() {
  if (!galleryModal) return;
  galleryModal.classList.remove("active");
  galleryModal.setAttribute("aria-hidden", "true");
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && galleryModal?.classList.contains("active")) {
    closeImageGallery();
  }
});

async function detectTarget() {
  const { data, error } = await supabaseClient
    .from("messages")
    .select("user_name")
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error || !data || data.length === 0) return;

  const found = data.find((m) => m.user_name && m.user_name !== user);
  if (found) {
    targetName = found.user_name;
    userDisplay.textContent = targetName;
    const avatarSrc = targetName.length % 2 === 0 ? "img/user2.png" : "img/user1.png";
    profileImgEl.src = avatarSrc;
  }
}

async function logUserAccess() {
  const { error } = await supabaseClient
    .from("user_logs")
    .upsert(
      {
        room_id: roomId,
        user_name: user,
        last_seen: new Date().toISOString(),
      },
      { onConflict: "room_id, user_name" }
    );

  if (error) {
    console.error("Gagal mencatat log user:", error);
  }
}

function formatLastSeen(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "-";
  const now = new Date();
  const diffInMinutes = Math.floor((now - date) / 60000);
  if (diffInMinutes < 1) return "Baru saja";
  if (diffInMinutes < 60) return `${diffInMinutes} mnt lalu`;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

async function fetchUserLogs() {
  const { data, error } = await supabaseClient
    .from("user_logs")
    .select("user_name, last_seen")
    .eq("room_id", roomId);

  if (error) {
    console.error("Gagal memuat user logs:", error);
    return;
  }

  userLogsContainer.innerHTML = "";
  if (!targetName) {
    userLogsContainer.innerHTML = `<span>Waiting...</span>`;
    return;
  }

  const targetLog = (data || []).find((log) => log.user_name === targetName);
  if (targetLog) {
    const timeStr = formatLastSeen(targetLog.last_seen);
    userLogsContainer.innerHTML = `
      <svg style="width: 12px; height: 12px; fill: #667781; display: inline-block; vertical-align: middle;" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640">
        <path d="M528 320C528 434.9 434.9 528 320 528C205.1 528 112 434.9 112 320C112 205.1 205.1 112 320 112C434.9 112 528 205.1 528 320zM64 320C64 461.4 178.6 576 320 576C461.4 576 576 461.4 576 320C576 178.6 461.4 64 320 64C178.6 64 64 178.6 64 320zM296 184L296 320C296 328 300 335.5 306.7 340L402.7 404C413.7 411.4 428.6 408.4 436 397.3C443.4 386.2 440.4 371.4 429.3 364L344 307.2L344 184C344 170.7 333.3 160 320 160C306.7 160 296 170.7 296 184z"/>
      </svg>
      <span>${escapeHtml(timeStr)}</span>
    `;
  } else {
    userLogsContainer.innerHTML = `<span>Waiting...</span>`;
  }
}

function createMessageElement(msg) {
  const isSentByMe = msg.user_name === user;
  const msgEl = document.createElement("div");
  msgEl.className = `message ${isSentByMe ? "sent" : "received"}`;
  msgEl.id = `msg-${msg.id}`;

  const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  let replyHTML = "";
  if (msg.parent) {
    const parentPreview = msg.parent.content || "[Lampiran]";
    replyHTML = `
      <div class="reply-context">
        <span class="reply-user">${escapeHtml(msg.parent.user_name)}</span>
        <div>${escapeHtml(parentPreview)}</div>
      </div>
    `;
  }

  let mediaHTML = "";
  if (msg.file_url && isSafeUrl(msg.file_url)) {
    const safeUrl = escapeHtml(msg.file_url);
    if (msg.file_type === "image") {
      mediaHTML = `<img src="${safeUrl}" alt="Lampiran gambar" style="max-width: 100%; border-radius: 6px; margin-top: 4px; cursor: pointer;" onclick="window.open('${safeUrl}', '_blank', 'noopener,noreferrer')">`;
    } else if (msg.file_type === "video") {
      mediaHTML = `<video src="${safeUrl}" controls style="max-width: 100%; border-radius: 6px; margin-top: 4px;"></video>`;
    }
  }

  const deleteBtn = isSentByMe
    ? `<button type="button" class="action-btn delete" onclick="deleteMessage(${Number(msg.id)})">Hapus</button>`
    : "";

  msgEl.innerHTML = `
    <span class="message-user">${escapeHtml(msg.user_name)}</span>
    ${replyHTML}
    ${mediaHTML}
    ${msg.content ? `<div>${escapeHtml(msg.content)}</div>` : ""}
    <div class="message-footer">
      <span class="message-time">${escapeHtml(timeStr)}</span>
      <button type="button" class="action-btn" onclick="triggerReply(${Number(msg.id)})">Balas</button>
      ${deleteBtn}
    </div>
  `;

  return msgEl;
}

function renderMessage(msg, position = "bottom", referenceNode = null) {
  if (!msg || msg.id === undefined || msg.id === null) return;
  if (document.getElementById(`msg-${msg.id}`)) return;

  messagesCache[msg.id] = msg;
  const msgEl = createMessageElement(msg);

  if (position === "top") {
    chatBox.insertBefore(msgEl, referenceNode || chatBox.firstChild);
  } else {
    chatBox.appendChild(msgEl);
  }
}

function scrollToBottom() {
  chatBox.scrollTop = chatBox.scrollHeight;
}

async function fetchMessages() {
  const { data, error } = await supabaseClient
    .from("messages")
    .select(`id, room_id, user_name, content, created_at, reply_to_id, file_url, file_type, parent:reply_to_id ( user_name, content )`)
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);

  if (error) {
    console.error("Gagal memuat pesan:", error);
    return;
  }

  const rows = (data || []).slice().reverse();
  chatBox.innerHTML = "";
  messagesCache = {};
  hasMoreMessages = (data || []).length === PAGE_SIZE;
  oldestMessageTime = rows.length > 0 ? rows[0].created_at : null;

  rows.forEach((msg) => {
    renderMessage(msg, "bottom");
  });

  scrollToBottom();
}

async function loadMoreMessages() {
  if (isLoadingMore || !hasMoreMessages || !oldestMessageTime) return;
  isLoadingMore = true;

  const previousHeight = chatBox.scrollHeight;

  const { data, error } = await supabaseClient
    .from("messages")
    .select(`id, room_id, user_name, content, created_at, reply_to_id, file_url, file_type, parent:reply_to_id ( user_name, content )`)
    .eq("room_id", roomId)
    .lt("created_at", oldestMessageTime)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);

  if (error) {
    console.error("Gagal memuat pesan lama:", error);
    isLoadingMore = false;
    return;
  }

  if (data && data.length > 0) {
    if (data.length < PAGE_SIZE) {
      hasMoreMessages = false;
    }
    const rows = data.slice().reverse();
    oldestMessageTime = rows[0].created_at;
    const referenceNode = chatBox.firstChild;

    rows.forEach((msg) => {
      renderMessage(msg, "top", referenceNode);
    });

    const heightDiff = chatBox.scrollHeight - previousHeight;
    chatBox.scrollTop = Math.max(0, heightDiff);
  } else {
    hasMoreMessages = false;
  }

  isLoadingMore = false;
}

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  const payload = {
    room_id: roomId,
    user_name: user,
    content: text,
    reply_to_id: selectedReplyId,
  };

  sendBtn.disabled = true;
  messageInput.value = "";
  const previousReplyId = selectedReplyId;
  cancelReply();

  const { error } = await supabaseClient.from("messages").insert([payload]);
  sendBtn.disabled = false;

  if (error) {
    console.error("Gagal mengirim pesan:", error);
    messageInput.value = text;
    selectedReplyId = previousReplyId;
    alert("Gagal mengirim pesan: " + error.message);
  } else {
    await detectTarget();
    await logUserAccess();
  }
});

attachBtn.addEventListener("click", () => {
  mediaInput.click();
});

mediaInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) {
    alert("Hanya file gambar atau video yang didukung.");
    mediaInput.value = "";
    return;
  }

  let fileToUpload = file;
  attachBtn.disabled = true;

  try {
    if (isImage && typeof imageCompression === "function") {
      try {
        const options = {
          maxSizeMB: 1,
          maxWidthOrHeight: 1280,
          useWebWorker: true,
        };
        fileToUpload = await imageCompression(file, options);
      } catch (compErr) {
        console.warn("Gagal kompresi gambar, menggunakan file asli:", compErr);
      }
    }

    const fileExt = fileToUpload.name && fileToUpload.name.includes(".")
      ? fileToUpload.name.split(".").pop()
      : isVideo
        ? "mp4"
        : "jpg";
    const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const filePath = `uploads/${fileName}`;

    const { error: uploadError } = await supabaseClient.storage
      .from("chat-files")
      .upload(filePath, fileToUpload);

    if (uploadError) {
      throw uploadError;
    }

    const { data: publicURLData } = supabaseClient.storage
      .from("chat-files")
      .getPublicUrl(filePath);

    const fileUrl = publicURLData?.publicUrl;
    const fileType = isVideo ? "video" : "image";

    const { error: insertError } = await supabaseClient.from("messages").insert([
      {
        room_id: roomId,
        user_name: user,
        content: "",
        file_url: fileUrl,
        file_type: fileType,
        reply_to_id: selectedReplyId,
      },
    ]);

    if (insertError) {
      throw insertError;
    }

    cancelReply();
    await detectTarget();
    await logUserAccess();
  } catch (err) {
    console.error("Gagal upload media:", err);
    alert("Gagal mengirim media: " + (err.message || err));
  } finally {
    mediaInput.value = "";
    attachBtn.disabled = false;
  }
});

function removeMessageFromView(deletedId) {
  if (deletedId === undefined || deletedId === null) return;
  const key = String(deletedId);
  const deletedEl = document.getElementById(`msg-${key}`);
  if (deletedEl) deletedEl.remove();
  delete messagesCache[key];

  if (String(selectedReplyId) === key) {
    cancelReply();
  }
}

async function deleteMessage(msgId) {
  const { error } = await supabaseClient
    .from("messages")
    .delete()
    .eq("id", msgId)
    .eq("user_name", user);

  if (error) {
    console.error("Gagal menghapus pesan:", error);
    alert("Gagal menghapus pesan: " + error.message);
    return;
  }

  removeMessageFromView(msgId);
}

function triggerReply(id) {
  const msg = messagesCache[id];
  if (!msg) return;
  selectedReplyId = id;
  replyUser.textContent = msg.user_name;
  if (msg.content) {
    replyText.textContent = msg.content;
  } else if (msg.file_type === "image") {
    replyText.textContent = "[Gambar]";
  } else if (msg.file_type === "video") {
    replyText.textContent = "[Video]";
  } else {
    replyText.textContent = "[Lampiran]";
  }
  replyPreview.classList.add("active");
  messageInput.focus();
}

function cancelReply() {
  selectedReplyId = null;
  replyPreview.classList.remove("active");
}

async function syncNotificationIconState() {
  const iconEl = document.getElementById("notification-icon");
  if (!iconEl || !("Notification" in window)) return;

  if (
    Notification.permission === "granted" &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  ) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) return;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        iconEl.style.fill = "#ffd53d";
      }
    } catch (err) {
      console.warn("Gagal memeriksa status push subscription:", err);
    }
  }
}

function subscribeRealtime() {
  supabaseClient
    .channel(`room_realtime_${roomId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `room_id=eq.${roomId}`,
      },
      async (payload) => {
        if (!payload?.new || document.getElementById(`msg-${payload.new.id}`)) {
          return;
        }

        await detectTarget();

        let msgToRender = payload.new;
        if (payload.new.reply_to_id) {
          const { data: fullMsg } = await supabaseClient
            .from("messages")
            .select(`id, room_id, user_name, content, created_at, reply_to_id, file_url, file_type, parent:reply_to_id ( user_name, content )`)
            .eq("id", payload.new.id)
            .single();
          if (fullMsg) {
            msgToRender = fullMsg;
          }
        }

        renderMessage(msgToRender, "bottom");
        scrollToBottom();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "DELETE",
        schema: "public",
        table: "messages",
      },
      (payload) => {
        const deletedId = payload?.old?.id;
        removeMessageFromView(deletedId);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "user_logs",
        filter: `room_id=eq.${roomId}`,
      },
      async () => {
        await fetchUserLogs();
      }
    )
    .subscribe();
}

async function init() {
  if (!su || !sa || !roomId || !user) {
    showError("Parameter konfigurasi tidak lengkap (su, sa, r, u).");
    return;
  }

  const supabaseURL = `https://${su}.supabase.co`;
  supabaseClient = window.supabase.createClient(supabaseURL, sa);

  const { data: rooms, error } = await supabaseClient
    .from("rooms")
    .select("id")
    .eq("id", roomId);

  if (error || !rooms || rooms.length === 0) {
    showError("Room not found");
    return;
  }

  chatBox.innerHTML = `
    <div class="chat-loader">
      <svg class="rotating-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640">
        <path d="M272 112C272 85.5 293.5 64 320 64C346.5 64 368 85.5 368 112C368 138.5 346.5 160 320 160C293.5 160 272 138.5 272 112zM272 528C272 501.5 293.5 480 320 480C346.5 480 368 501.5 368 528C368 554.5 346.5 576 320 576C293.5 576 272 554.5 272 528zM112 272C138.5 272 160 293.5 160 320C160 346.5 138.5 368 112 368C85.5 368 64 346.5 64 320C64 293.5 85.5 272 112 272zM480 320C480 293.5 501.5 272 528 272C554.5 272 576 293.5 576 320C576 346.5 554.5 368 528 368C501.5 368 480 346.5 480 320zM139 433.1C157.8 414.3 188.1 414.3 206.9 433.1C225.7 451.9 225.7 482.2 206.9 501C188.1 519.8 157.8 519.8 139 501C120.2 482.2 120.2 451.9 139 433.1zM139 139C157.8 120.2 188.1 120.2 206.9 139C225.7 157.8 225.7 188.1 206.9 206.9C188.1 225.7 157.8 225.7 139 206.9C120.2 188.1 120.2 157.8 139 139zM501 433.1C519.8 451.9 519.8 482.2 501 501C482.2 519.8 451.9 519.8 433.1 501C414.3 482.2 414.3 451.9 433.1 433.1C451.9 414.3 482.2 414.3 501 433.1z"/>
      </svg>
    </div>
  `;

  await detectTarget();
  await logUserAccess();
  await fetchMessages();
  await fetchUserLogs();
  await syncNotificationIconState();
  subscribeRealtime();

  chatBox.addEventListener("scroll", () => {
    if (chatBox.scrollTop <= 1) {
      loadMoreMessages();
    }
  });
}

init();

if ("serviceWorker" in navigator && "PushManager" in window) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .then(async (reg) => {
        console.log("Service Worker berhasil didaftarkan scope:", reg.scope);
        await syncNotificationIconState();
      })
      .catch((err) => {
        console.error(err);
      });
  });
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    alert("Notification is not supported");
    return;
  }
  if (!vapid) {
    alert("VAPID key belum tersedia");
    return;
  }
  if (!supabaseClient) {
    alert("Klien belum siap");
    return;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid),
      });

      const { error } = await supabaseClient
        .from("push_subscriptions")
        .insert([{ user_id: user, subscription }]);

      if (error) {
        alert(error.message);
      } else {
        alert("Notification granted");
        document.getElementById("notification-icon").style.fill = "#ffd53d";
      }
    } else {
      alert("Notification blocked");
    }
  } catch (err) {
    alert(err.message);
  }
}

["click", "mousemove", "keydown", "touchstart"].forEach((eventType) => {
  window.addEventListener(eventType, () => {
    if (window.parent !== window) {
      window.parent.postMessage("reset-timer", "*");
    }
  });
});