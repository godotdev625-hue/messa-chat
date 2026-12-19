
/* =========================================
   MESSA - FIREBASE MESSENGER
   FREE PHOTO + VOICE NOTE
   NO FIREBASE STORAGE REQUIRED
========================================= */

const firebaseConfig = {
    apiKey: "AIzaSyAH3xiAjtJ6XkuzEsrzqUxFO_h3Yiuv0RQ",
    authDomain: "messa-instant-messaging-c1cc3.firebaseapp.com",
    projectId: "messa-instant-messaging-c1cc3",
    storageBucket: "messa-instant-messaging-c1cc3.firebasestorage.app",
    messagingSenderId: "222618502491",
    appId: "1:222618502491:web:5b8097d9943ad5abb2867e",
    measurementId: "G-75J8W4QMZH"
  };
  
  firebase.initializeApp(firebaseConfig);
  
  const auth = firebase.auth();
  const db = firebase.firestore();
  const $ = id => document.getElementById(id);

  /* Automatic desktop / tablet / mobile layout detection. */
  function detectMessaLayout() {
    const width = window.innerWidth || document.documentElement.clientWidth;
    const mobile = width <= 760;
    const tablet = width > 760 && width <= 1024;
    document.body.classList.toggle("mobile-mode", mobile);
    document.body.classList.toggle("tablet-mode", tablet);
    if (!mobile) document.body.classList.remove("mobile-chat-open");
  }
  detectMessaLayout();
  window.addEventListener("resize", detectMessaLayout, { passive: true });
  window.addEventListener("orientationchange", () => setTimeout(detectMessaLayout, 120), { passive: true });
  
  const STORAGE = { settings: "messa_settings" };

  const MEDIA_WORKER_URL = "https://messa-b2-upload.godotdev625.workers.dev";
  const MAX_VIDEO_SIZE = 400 * 1024 * 1024;
  const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/3gpp", "video/3gpp2"];
  
  let currentUser = null;
  let userData = null;
  let contacts = [];
  let settings = JSON.parse(localStorage.getItem(STORAGE.settings) || "{}");
  
  let authMode = "login";
  let zIndex = 10;
  let activeWindow = null;
  let selectedContact = null;
  let minimizedWindows = new Set();
  let audioContext = null;
  let startupSoundPlayed = false;
  
  let contactsUnsubscribe = null;
  let profileUnsubscribe = null;
  let publicRoomUnsubscribe = null;
  
  const messageListeners = new Map();
  
  const statusIcons = {
    online: "🟢",
    busy: "🔴",
    away: "🟡",
    offline: "⚫"
  };
  
  const statusLabels = {
    online: "Online",
    busy: "Busy",
    away: "Away",
    offline: "Offline"
  };
  
  /* =========================================
     GENERAL
  ========================================= */
  
  function showError(message) {
    $("authError").textContent = message;
    playSound("error");
  }
  
  function setConnection(message) {
    $("connectionStatus").textContent = message;
  }
  
  function saveSettings() {
    localStorage.setItem(STORAGE.settings, JSON.stringify(settings));
  }
  
  function makeAvatar(element, photo, emoji) {
    if (!element) return;
  
    element.innerHTML = "";
  
    if (photo) {
      const img = document.createElement("img");
      img.src = photo;
      img.alt = "Profile photo";
      element.appendChild(img);
    } else {
      element.textContent = emoji || "😎";
    }
  }
  
  function makePhotoData(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        reject(new Error("Pilih file gambar."));
        return;
      }
  
      if (file.size > 8 * 1024 * 1024) {
        reject(new Error("Ukuran foto maksimal 8 MB."));
        return;
      }
  
      const reader = new FileReader();
  
      reader.onerror = () => reject(new Error("Gagal membaca foto."));
  
      reader.onload = () => {
        const image = new Image();
  
        image.onerror = () => reject(new Error("File gambar tidak valid."));
  
        image.onload = () => {
          const canvas = document.createElement("canvas");
          const max = 256;
  
          let width = image.width;
          let height = image.height;
  
          if (width > height && width > max) {
            height = Math.round(height * max / width);
            width = max;
          } else if (height > max) {
            width = Math.round(width * max / height);
            height = max;
          }
  
          canvas.width = width;
          canvas.height = height;
  
          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0, width, height);
  
          const result = canvas.toDataURL("image/jpeg", 0.72);
  
          if (result.length > 250000) {
            reject(new Error("Foto terlalu besar setelah dikompres. Coba gambar lain."));
            return;
          }
  
          resolve(result);
        };
  
        image.src = reader.result;
      };
  
      reader.readAsDataURL(file);
    });
  }
  
  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Gagal memproses rekaman."));
      reader.readAsDataURL(blob);
    });
  }
  
  /* =========================================
     AUTHENTICATION
  ========================================= */
  
  function showAuth(mode) {
    authMode = mode;
  
    $("loginTab").classList.toggle("active", mode === "login");
    $("registerTab").classList.toggle("active", mode === "register");
  
    $("authSubmit").textContent =
      mode === "login" ? "Sign In" : "Create Account";
  
    $("usernameField").classList.toggle("hidden", mode !== "register");
    $("authUsername").required = mode === "register";
    $("authPassword").value = "";
  
    showError("");
  }
  
  $("authForm").addEventListener("submit", async event => {
    event.preventDefault();
  
    const email = $("authEmail").value.trim().toLowerCase();
    const password = $("authPassword").value;
    const username = $("authUsername").value.trim().toLowerCase();
  
    if (password.length < 6) {
      showError("Password minimal 6 karakter.");
      return;
    }
  
    try {
      $("authSubmit").disabled = true;
      showError("Please wait...");
  
      if (authMode === "register") {
        if (!/^[a-z0-9_]{3,18}$/.test(username)) {
          throw new Error("Username harus 3-18 karakter: huruf, angka, underscore.");
        }
  
        const existing = await db.collection("users")
          .where("usernameLower", "==", username)
          .limit(1)
          .get();
  
        if (!existing.empty) {
          throw new Error("Username sudah digunakan.");
        }
  
        const result = await auth.createUserWithEmailAndPassword(email, password);
  
        await db.collection("users").doc(result.user.uid).set({
          uid: result.user.uid,
          username,
          usernameLower: username,
          displayName: username,
          avatar: "😎",
          photoData: "",
          message: "Hey there! I'm using Messa.",
          status: "online",
          guest: false,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          lastSeen: firebase.firestore.FieldValue.serverTimestamp()
        });
  
      } else {
        await auth.signInWithEmailAndPassword(email, password);
      }
  
    } catch (error) {
      showError(authErrorMessage(error));
    } finally {
      $("authSubmit").disabled = false;
    }
  });
  
  async function guestLogin() {
    try {
      $("guestButton").disabled = true;
      showError("Creating guest session...");
  
      const result = await auth.signInAnonymously();
      const uid = result.user.uid;
      const guestName = "Guest_" + uid.substring(0, 6);
  
      const userRef = db.collection("users").doc(uid);
      const existing = await userRef.get();
  
      if (!existing.exists) {
        await userRef.set({
          uid,
          username: guestName.toLowerCase(),
          usernameLower: guestName.toLowerCase(),
          displayName: guestName,
          avatar: "👤",
          photoData: "",
          message: "I'm visiting Messa as a guest!",
          status: "online",
          guest: true,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          lastSeen: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
  
    } catch (error) {
      showError(authErrorMessage(error));
    } finally {
      $("guestButton").disabled = false;
    }
  }
  
  function authErrorMessage(error) {
    const messages = {
      "auth/email-already-in-use": "Email sudah terdaftar.",
      "auth/invalid-email": "Email tidak valid.",
      "auth/weak-password": "Password terlalu lemah.",
      "auth/user-not-found": "Akun tidak ditemukan.",
      "auth/wrong-password": "Password salah.",
      "auth/invalid-credential": "Email atau password salah.",
      "auth/network-request-failed": "Periksa koneksi internet.",
      "auth/operation-not-allowed": "Metode login belum diaktifkan di Firebase.",
      "auth/too-many-requests": "Terlalu banyak percobaan."
    };
  
    return messages[error.code] || error.message || "Terjadi kesalahan.";
  }
  
  /* =========================================
     AUTH STATE
  ========================================= */
  
  auth.onAuthStateChanged(async user => {
    cleanupListeners();
  
    if (!user) {
      currentUser = null;
      userData = null;
  
      $("desktop").classList.add("hidden");
      $("loginScreen").classList.remove("hidden");
      return;
    }
  
    try {
      currentUser = user;
  
      const userRef = db.collection("users").doc(user.uid);
      let snapshot = await userRef.get();
  
      if (!snapshot.exists) {
        const guestName = "Guest_" + user.uid.substring(0, 6);
  
        await userRef.set({
          uid: user.uid,
          username: guestName.toLowerCase(),
          usernameLower: guestName.toLowerCase(),
          displayName: guestName,
          avatar: "👤",
          photoData: "",
          message: "Hello from Messa!",
          status: "online",
          guest: user.isAnonymous,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          lastSeen: firebase.firestore.FieldValue.serverTimestamp()
        });
  
        snapshot = await userRef.get();
      }
  
      userData = snapshot.data();
  
      await updatePresence("online");
  
      $("loginScreen").classList.add("hidden");
      $("desktop").classList.remove("hidden");
  
      applySettings();
      armWindowsStartupSound();
      installProfilePhotoControls();
      refreshDesktop();
      startContactsListener();
      installPublicRoomButton();
  
      openWindow("messengerWindow");
      setConnection("● Connected to Messa");
  
      profileUnsubscribe = userRef.onSnapshot(doc => {
        if (!doc.exists) return;
        userData = doc.data();
        refreshDesktop();
      });
  
    } catch (error) {
      console.error(error);
      setConnection("● Connection error");
      alert("Could not load your Messa profile: " + error.message);
    }
  });
  
  async function updatePresence(status) {
    if (!currentUser) return;
  
    try {
      await db.collection("users").doc(currentUser.uid).update({
        status,
        lastSeen: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch (error) {
      console.warn("Presence update failed:", error);
    }
  }
  
  /* =========================================
     CLEANUP
  ========================================= */
  
  function stopMessageListener(uid) {
    const unsubscribe = messageListeners.get(uid);
  
    if (unsubscribe) {
      unsubscribe();
      messageListeners.delete(uid);
    }
  }
  
  function cleanupListeners() {
    if (contactsUnsubscribe) {
      contactsUnsubscribe();
      contactsUnsubscribe = null;
    }
  
    if (profileUnsubscribe) {
      profileUnsubscribe();
      profileUnsubscribe = null;
    }
  
    if (publicRoomUnsubscribe) {
      publicRoomUnsubscribe();
      publicRoomUnsubscribe = null;
    }
  
    messageListeners.forEach(unsubscribe => unsubscribe());
    messageListeners.clear();
  }
  
  async function logout() {
    try {
      await updatePresence("offline");
      cleanupListeners();
      await auth.signOut();
    } catch (error) {
      alert(error.message);
    }
  
    currentUser = null;
    userData = null;
    contacts = [];
    selectedContact = null;
  
    minimizedWindows.clear();
  
    $("chatWindows").innerHTML = "";
    $("taskbarApps").innerHTML = "";
    $("startMenu").classList.add("hidden");
  }
  
  /* =========================================
     PROFILE PHOTO
  ========================================= */
  
  function installProfilePhotoControls() {
    if ($("profilePhotoInput")) return;
  
    const emojiInput = $("profileEmoji");
  
    const wrapper = document.createElement("div");
    wrapper.className = "photo-upload";
  
    const label = document.createElement("label");
    label.textContent = "Profile Photo";
  
    const input = document.createElement("input");
    input.id = "profilePhotoInput";
    input.type = "file";
    input.accept = "image/*";
  
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "📷 Upload Profile Photo";
  
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove Photo";
    remove.style.color = "#333";
    remove.style.background = "linear-gradient(white,#ddd)";
    remove.style.borderColor = "#999";
  
    button.addEventListener("click", () => input.click());
  
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
  
      try {
        const data = await makePhotoData(file);
  
        makeAvatar($("profileAvatar"), data, userData?.avatar);
        input.dataset.photo = data;
  
      } catch (error) {
        alert(error.message);
      }
    });
  
    remove.addEventListener("click", () => {
      input.dataset.photo = "";
      input.value = "";
      makeAvatar($("profileAvatar"), "", $("profileEmoji").value || "😎");
    });
  
    wrapper.append(label, input, button, remove);
    emojiInput.parentNode.insertBefore(wrapper, emojiInput.nextSibling);
  }
  
  function refreshDesktop() {
    if (!userData) return;
  
    $("sidebarUsername").textContent =
      userData.displayName || userData.username;
    const startUser = $("startScreenUser");
    if (startUser) startUser.textContent = userData.displayName || userData.username || "Your account";
  
    makeAvatar($("sidebarAvatar"), userData.photoData, userData.avatar);
    $("statusSelect").value = userData.status || "online";
  
    $("profileUsername").value = userData.username || "";
    $("profileName").value = userData.displayName || "";
    $("profileEmoji").value = userData.avatar || "😎";
    $("profileMessage").value = userData.message || "";
  
    makeAvatar($("profileAvatar"), userData.photoData, userData.avatar);
  
    const photoInput = $("profilePhotoInput");
    if (photoInput) photoInput.dataset.photo = userData.photoData || "";
  
    renderContacts();
  }
  
  async function saveProfile() {
    if (!currentUser || !userData) return;
  
    const name = $("profileName").value.trim();
    const avatar = $("profileEmoji").value.trim();
    const message = $("profileMessage").value.trim();
    const photoInput = $("profilePhotoInput");
  
    if (!name || !avatar) {
      alert("Isi display name dan avatar.");
      return;
    }
  
    try {
      await db.collection("users").doc(currentUser.uid).update({
        displayName: name,
        avatar,
        message,
        photoData: photoInput?.dataset.photo || ""
      });
  
      alert("Profile updated!");
  
    } catch (error) {
      alert("Could not update profile: " + error.message);
    }
  }
  
  async function changeStatus(status) {
    if (!currentUser) return;
  
    await updatePresence(status);
    playSound("status");
  }
  
  /* =========================================
     CONTACTS
  ========================================= */
  
  function startContactsListener() {
    if (!currentUser) return;
  
    contactsUnsubscribe = db.collection("users")
      .doc(currentUser.uid)
      .collection("contacts")
      .onSnapshot(async snapshot => {
        const ids = snapshot.docs.map(doc => doc.id);
        const updated = [];
  
        for (const uid of ids) {
          try {
            const userDoc = await db.collection("users").doc(uid).get();
  
            if (userDoc.exists) updated.push(userDoc.data());
          } catch (error) {
            console.warn(error);
          }
        }
  
        contacts = updated;
        renderContacts();
  
      }, error => {
        console.error(error);
        setConnection("● Contacts unavailable");
      });
  }
  
  function renderContacts() {
    if (!currentUser || !$("contactList")) return;
  
    const list = $("contactList");
    const query = $("contactSearch").value.toLowerCase();
  
    list.innerHTML = "";
  
    const filtered = contacts.filter(contact =>
      (contact.displayName || contact.username || "")
        .toLowerCase().includes(query)
    );
  
    filtered.forEach(contact => {
      const item = document.createElement("div");
      item.className = "contact-item";
  
      if (selectedContact === contact.uid) {
        item.classList.add("selected");
      }
  
      const avatar = document.createElement("div");
      avatar.className = "contact-avatar";
      makeAvatar(avatar, contact.photoData, contact.avatar || "🙂");
  
      const details = document.createElement("div");
      details.className = "contact-details";
  
      const name = document.createElement("strong");
      name.textContent = contact.displayName || contact.username;
  
      const status = document.createElement("small");
      status.textContent =
        contact.message || statusLabels[contact.status] || "Offline";
  
      details.append(name, status);
  
      const dot = document.createElement("span");
      dot.className = "online-dot";
      dot.textContent = statusIcons[contact.status] || "⚫";
  
      item.append(avatar, details, dot);
      item.addEventListener("click", () => openChat(contact.uid));
  
      list.appendChild(item);
    });
  
    $("friendCount").textContent = `${contacts.length} Contacts`;
  }
  
  async function addContact() {
    if (!currentUser) return;
  
    const username = prompt("Enter your friend's username:");
    if (!username) return;
  
    const clean = username.trim().toLowerCase();
  
    if (!/^[a-z0-9_]{3,18}$/.test(clean)) {
      alert("Enter a valid username.");
      return;
    }
  
    if (clean === userData.usernameLower) {
      alert("You cannot add yourself.");
      return;
    }
  
    try {
      const result = await db.collection("users")
        .where("usernameLower", "==", clean)
        .limit(1)
        .get();
  
      if (result.empty) {
        alert("User not found.");
        return;
      }
  
      const friend = result.docs[0].data();
  
      const ownContact = db.collection("users")
        .doc(currentUser.uid)
        .collection("contacts")
        .doc(friend.uid);
  
      const friendContact = db.collection("users")
        .doc(friend.uid)
        .collection("contacts")
        .doc(currentUser.uid);
  
      const batch = db.batch();
  
      batch.set(ownContact, {
        uid: friend.uid,
        addedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
  
      batch.set(friendContact, {
        uid: currentUser.uid,
        addedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
  
      await batch.commit();
  
      alert(`${friend.displayName} added to contacts!`);
  
    } catch (error) {
      alert("Could not add friend: " + error.message);
    }
  }
  
  /* =========================================
     VOICE RECORDER
  ========================================= */
  
  async function recordVoice(onComplete, button, status) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      alert("Browser ini tidak mendukung perekaman suara. Coba Chrome melalui HTTPS.");
      return;
    }
  
    let stream;
  
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
  
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      const chunks = [];
  
      let stopped = false;
      let timer;
  
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
      };
  
      recorder.onstop = async () => {
        clearTimeout(timer);
        stream.getTracks().forEach(track => track.stop());
  
        button.classList.remove("recording");
        button.textContent = "🎙️";
        status.textContent = "";
  
        if (stopped) return;
        stopped = true;
  
        const blob = new Blob(chunks, { type: recorder.mimeType });
  
        if (blob.size > 500000) {
          alert("Voice note terlalu besar. Coba rekam lebih singkat.");
          return;
        }
  
        try {
          const data = await blobToDataURL(blob);
          await onComplete(data);
        } catch (error) {
          alert(error.message);
        }
      };
  
      recorder.start();
  
      button.classList.add("recording");
      button.textContent = "⏹";
      status.textContent = "Recording... max 15s";
  
      const stopRecording = () => {
        if (recorder.state === "recording") recorder.stop();
      };
  
      button.onclick = stopRecording;
      timer = setTimeout(stopRecording, 15000);
  
    } catch (error) {
      if (stream) stream.getTracks().forEach(track => track.stop());
      alert("Tidak bisa mengakses mikrofon: " + error.message);
    }
  }
  
  function addVoiceControls(compose, sendVoice) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "record-button";
    button.textContent = "🎙️";
    button.title = "Record voice note";
  
    const status = document.createElement("span");
    status.className = "record-status";
  
    button.addEventListener("click", () => {
      if (button.classList.contains("recording")) return;
      recordVoice(sendVoice, button, status);
    });
  
    compose.append(button, status);
  }
  

  function getSupportedVideoType(file) {
    const name = (file?.name || "").toLowerCase();
    const extension = name.includes(".") ? name.split(".").pop() : "";
    const mime = (file?.type || "").toLowerCase();
    const byExtension = {
      mp4: "video/mp4",
      "3gp": "video/3gpp",
      "3g2": "video/3gpp2"
    };

    // Some browsers report an empty or generic MIME type for 3GP files.
    if (byExtension[extension]) return byExtension[extension];
    if (ALLOWED_VIDEO_TYPES.includes(mime)) return mime;
    return "";
  }

  function addMediaControls(compose, sendVideo) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".mp4,.3gp,.3g2,video/mp4,video/3gpp,video/3gpp2";
    input.hidden = true;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "media-button";
    button.textContent = "📎";
    button.title = "Kirim video MP4 / 3GP (maksimal 400 MB)";

    const status = document.createElement("span");
    status.className = "media-status";
    status.setAttribute("aria-live", "polite");

    button.addEventListener("click", () => input.click());

    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if (!file) return;

      const videoType = getSupportedVideoType(file);
      if (!videoType) {
        alert("Format tidak didukung. Pilih video MP4, 3GP, atau 3G2.");
        input.value = "";
        return;
      }
      if (file.size <= 0 || file.size > MAX_VIDEO_SIZE) {
        alert("Ukuran video maksimal 400 MB.");
        input.value = "";
        return;
      }

      button.disabled = true;
      input.disabled = true;
      status.textContent = "Mengunggah video...";

      try {
        const uploaded = await uploadVideoToB2(file, videoType);
        const sent = await sendVideo({
          videoObjectKey: uploaded.objectKey,
          videoName: file.name.slice(0, 180),
          videoType,
          videoSize: file.size
        });
        if (sent === false) {
          throw new Error("Video terunggah, tetapi pesan gagal disimpan ke Firestore.");
        }
        status.textContent = "Video terkirim";
      } catch (error) {
        console.error("Video upload failed:", error);
        alert("Video gagal dikirim: " + error.message);
        status.textContent = "Gagal";
      } finally {
        button.disabled = false;
        input.disabled = false;
        input.value = "";
        setTimeout(() => {
          if (status.isConnected) status.textContent = "";
        }, 4000);
      }
    });

    compose.append(button, input, status);
  }

  async function mediaWorkerRequest(path, body) {
    if (!currentUser) throw new Error("Silakan login terlebih dahulu.");

    // Paksa Firebase menerbitkan token ID terbaru sebelum meminta URL B2.
    // Ini mencegah token lama/kedaluwarsa dikirim ke Cloudflare Worker.
    const token = await currentUser.getIdToken(true);
    if (!token) throw new Error("Firebase tidak berhasil menerbitkan token login. Keluar lalu login kembali.");

    const response = await fetch(MEDIA_WORKER_URL + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: JSON.stringify(body)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.error || data.message || "Worker media tidak merespons dengan benar.";
      if (response.status === 401 || response.status === 403) {
        throw new Error("Worker menolak token Firebase (HTTP " + response.status + "): " + detail + ". Jika baru mengganti konfigurasi Firebase, periksa FIREBASE_WEB_API_KEY di Cloudflare Worker dan pastikan project ID sama.");
      }
      throw new Error(detail + " (HTTP " + response.status + ")");
    }
    return data;
  }

  async function uploadVideoToB2(file, contentType = getSupportedVideoType(file)) {
    if (!contentType || !ALLOWED_VIDEO_TYPES.includes(contentType)) {
      throw new Error("Tipe video tidak didukung.");
    }

    const signed = await mediaWorkerRequest("/create-upload", {
      size: file.size,
      contentType
    });
    if (!signed.uploadUrl || !signed.objectKey) {
      throw new Error("Worker tidak memberikan alamat upload.");
    }

    const response = await fetch(signed.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: file
    });
    if (!response.ok) {
      throw new Error("Upload ke Backblaze gagal (HTTP " + response.status + "). Periksa CORS bucket B2.");
    }
    return signed;
  }

  async function loadVideoPlayer(video, objectKey) {
    try {
      const result = await mediaWorkerRequest("/create-download", { objectKey });
      if (!result.downloadUrl) throw new Error("Worker tidak memberikan alamat download.");
      video.src = result.downloadUrl;
      video.load();
    } catch (error) {
      console.error("Video download failed:", error);
      const notice = document.createElement("span");
      notice.className = "media-error";
      notice.textContent = "Video tidak dapat dimuat: " + error.message;
      video.replaceWith(notice);
    }
  }

  /* =========================================
     PRIVATE CHAT
  ========================================= */
  
  function chatIdFor(uid) {
    return [currentUser.uid, uid].sort().join("_");
  }
  
  async function openChat(uid) {
    if (!currentUser) return;
  
    const contact = contacts.find(item => item.uid === uid);
    if (!contact) return;

    if (uid === currentUser.uid) return;

    selectedContact = uid;

    const windowId = "chat_" + uid;
    let chatWindow = $(windowId);

    if (!chatWindow) {
      createChatWindow(contact);
      chatWindow = $(windowId);
    }

    minimizedWindows.delete(windowId);
    chatWindow.classList.remove("hidden");
    renderContacts();
    openWindow(windowId);

    // Create the parent chat document before subscribing to its messages.
    // Firestore Rules use chats/{chatId}.members to authorize message reads.
    try {
      const chatRef = db.collection("chats").doc(chatIdFor(uid));
      await chatRef.set({
        members: [currentUser.uid, uid].sort(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      listenToMessages(uid);
    } catch (error) {
      console.error("Could not initialize private chat:", error);
      const container = $("messages_" + uid);
      if (container) {
        container.innerHTML = "";
        const notice = document.createElement("p");
        notice.textContent = "Chat gagal dibuka: " + error.message;
        container.appendChild(notice);
      }
    }
  }
  
  function createChatWindow(contact) {
    const windowId = "chat_" + contact.uid;
  
    const win = document.createElement("section");
    win.id = windowId;
    win.className = "window chat-window";
  
    const offset = document.querySelectorAll(".chat-window").length * 22;
  
    win.style.left = `${Math.max(10, 180 + offset)}px`;
    win.style.top = `${Math.max(40, 70 + offset)}px`;
  
    const titlebar = document.createElement("header");
    titlebar.className = "titlebar";
  
    const title = document.createElement("span");
    title.textContent = `💬 Chat with ${contact.displayName || contact.username}`;
  
    const controls = document.createElement("div");
    controls.className = "window-controls";
  
    const minimize = document.createElement("button");
    minimize.textContent = "_";
    minimize.addEventListener("click", () => minimizeWindow(windowId));
  
    const maximize = document.createElement("button");
    maximize.textContent = "□";
    maximize.addEventListener("click", () => toggleMaximize(windowId));
  
    const close = document.createElement("button");
    close.className = "close-btn";
    close.textContent = "×";
    close.addEventListener("click", () => closeWindow(windowId));
  
    controls.append(minimize, maximize, close);
    titlebar.append(title, controls);
  
    titlebar.addEventListener("mousedown", event => startDrag(event, windowId));
  
    const header = document.createElement("div");
    header.className = "chat-header";
  
    const headerAvatar = document.createElement("span");
    if (contact.photoData) {
      const img = document.createElement("img");
      img.src = contact.photoData;
      img.style.width = "30px";
      img.style.height = "30px";
      img.style.objectFit = "cover";
      img.style.borderRadius = "5px";
      headerAvatar.appendChild(img);
    } else {
      headerAvatar.textContent = contact.avatar || "🙂";
    }
  
    const headerText = document.createElement("span");
    headerText.textContent =
      ` ${contact.displayName || contact.username} — ${statusLabels[contact.status] || "Offline"}`;
  
    header.append(headerAvatar, headerText);
  
    const chatMessages = document.createElement("div");
    chatMessages.className = "chat-messages";
    chatMessages.id = "messages_" + contact.uid;
  
    const compose = document.createElement("form");
    compose.className = "chat-compose";
  
    const input = document.createElement("input");
    input.placeholder = "Type a message...";
    input.maxLength = 1000;
    input.autocomplete = "off";
  
    const send = document.createElement("button");
    send.type = "submit";
    send.textContent = "Send";
  
    compose.append(input, send);
  
    addVoiceControls(compose, async audioData => {
      await sendMessage(contact.uid, "", audioData);
    });

    addMediaControls(compose, async media => {
      return await sendMessage(contact.uid, "", "", media);
    });
  
    compose.addEventListener("submit", async event => {
      event.preventDefault();
  
      const value = input.value.trim();
      if (!value) return;
  
      input.value = "";
      send.disabled = true;
  
      try {
        await sendMessage(contact.uid, value);
      } finally {
        send.disabled = false;
        input.focus();
      }
    });
  
    win.append(titlebar, header, chatMessages, compose);
    $("chatWindows").appendChild(win);
  }
  
  /* =========================================
     PRIVATE MESSAGE LISTENERS
  ========================================= */
  
  function listenToMessages(uid) {
    if (!currentUser || messageListeners.has(uid)) return;
  
    const chatId = chatIdFor(uid);
  
    let firstSnapshot = true;
    const unsubscribe = db.collection("chats")
      .doc(chatId)
      .collection("messages")
      .orderBy("createdAt", "asc")
      .limit(200)
      .onSnapshot(snapshot => {
        if (!firstSnapshot) {
          const incoming = snapshot.docChanges().some(change =>
            change.type === "added" && change.doc.data().senderId !== currentUser?.uid
          );
          if (incoming) playSound("incoming");
        }
        firstSnapshot = false;
        renderChat(uid, snapshot.docs);
      }, error => {
        console.error("Message listener error:", error);
  
        const container = $("messages_" + uid);
  
        if (container) {
          container.innerHTML = "";
          const notice = document.createElement("p");
          notice.textContent = "Unable to load messages. Check Firestore Rules.";
          container.appendChild(notice);
        }
  
        stopMessageListener(uid);
      });
  
    messageListeners.set(uid, unsubscribe);
  }
  
  function addMessageContent(container, msg) {
    if (msg.text) {
      const content = document.createElement("div");
      content.className = "message-text";
      content.textContent = msg.text;
      container.appendChild(content);
    }

    if (msg.videoObjectKey) {
      const label = document.createElement("span");
      label.className = "video-label";
      label.textContent = "🎬 " + (msg.videoName || "Video");

      const player = document.createElement("video");
      player.className = "message-video";
      player.controls = true;
      player.playsInline = true;
      player.preload = "metadata";
      player.setAttribute("aria-label", msg.videoName || "Video message");
      container.append(label, player);
      loadVideoPlayer(player, msg.videoObjectKey);
      return;
    }

    if (msg.audioData) {
      const label = document.createElement("span");
      label.className = "voice-label";
      label.textContent = "🎙️ Voice note";

      const player = document.createElement("audio");
      player.className = "voice-player";
      player.controls = true;
      player.src = msg.audioData;
      player.preload = "none";
      container.append(label, player);
    }
  }

  function renderChat(uid, docs) {
    const container = $("messages_" + uid);
    if (!container) return;
  
    container.innerHTML = "";
  
    docs.forEach(doc => {
      const msg = doc.data();
  
      const bubble = document.createElement("div");
      bubble.className = "message " +
        (msg.senderId === currentUser.uid ? "mine" : "theirs");
  
      const author = document.createElement("strong");
      author.textContent =
        msg.senderId === currentUser.uid ? "You" : (msg.senderName || "Friend");
  
      addMessageContent(bubble, msg);
  
      const time = document.createElement("small");
  
      if (msg.createdAt?.toDate) {
        time.textContent = msg.createdAt.toDate().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit"
        });
      } else {
        time.textContent = "Sending...";
      }
  
      bubble.prepend(author);
      bubble.appendChild(time);
      container.appendChild(bubble);
    });
  
    container.scrollTop = container.scrollHeight;
  }
  
  /* =========================================
     SEND PRIVATE MESSAGE
  ========================================= */
  
  async function sendMessage(uid, text, audioData = "", media = null) {
    if (!currentUser || !userData) return;
  
    if (!text && !audioData && !media) return;
  
    const chatId = chatIdFor(uid);
    const chatRef = db.collection("chats").doc(chatId);
  
    try {
      await chatRef.set({
        members: [currentUser.uid, uid].sort(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
  
      const message = {
        senderId: currentUser.uid,
        senderName: userData.displayName || userData.username,
        senderAvatar: userData.avatar || "👤",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };
  
      if (media) {
        Object.assign(message, media);
      } else if (audioData) {
        message.audioData = audioData;
      } else {
        message.text = text;
      }
  
      await chatRef.collection("messages").add(message);
      playSound("message");
      return true;
  
    } catch (error) {
      alert("Message could not be sent: " + error.message);
      return false;
    }
  }
  
  /* =========================================
     PUBLIC ROOM BUTTON
  ========================================= */
  
  function installPublicRoomButton() {
    if (!currentUser) return;
  
    const contactList = $("contactList");
  
    if (!contactList || $("publicRoomButton")) return;
  
    const button = document.createElement("button");
    button.id = "publicRoomButton";
    button.type = "button";
    button.textContent = "🌐 Public Chat Room";
  
    button.style.width = "calc(100% - 12px)";
    button.style.margin = "6px";
    button.style.padding = "10px";
    button.style.cursor = "pointer";
    button.style.fontWeight = "bold";
    button.style.border = "1px solid #777";
    button.style.borderRadius = "4px";
  
    button.addEventListener("click", openPublicRoom);
  
    contactList.parentNode.insertBefore(button, contactList);
  }
  
  /* =========================================
     PUBLIC CHAT ROOM
  ========================================= */
  
  function openPublicRoom() {
    if (!currentUser || !userData) return;
  
    const windowId = "publicRoomWindow";
    let win = $(windowId);
  
    if (!win) {
      createPublicRoomWindow();
      win = $(windowId);
    }
  
    minimizedWindows.delete(windowId);
    win.classList.remove("hidden");
  
    openWindow(windowId);
    listenToPublicRoom();
  }
  
  function createPublicRoomWindow() {
    const windowId = "publicRoomWindow";
  
    const win = document.createElement("section");
    win.id = windowId;
    win.className = "window chat-window";
    win.style.left = "180px";
    win.style.top = "65px";
    win.style.width = "440px";
    win.style.height = "430px";
  
    const titlebar = document.createElement("header");
    titlebar.className = "titlebar";
  
    const title = document.createElement("span");
    title.textContent = "🌐 Messa Public Chat Room";
  
    const controls = document.createElement("div");
    controls.className = "window-controls";
  
    const minimize = document.createElement("button");
    minimize.textContent = "_";
    minimize.addEventListener("click", () => minimizeWindow(windowId));
  
    const maximize = document.createElement("button");
    maximize.textContent = "□";
    maximize.addEventListener("click", () => toggleMaximize(windowId));
  
    const close = document.createElement("button");
    close.className = "close-btn";
    close.textContent = "×";
    close.addEventListener("click", () => closeWindow(windowId));
  
    controls.append(minimize, maximize, close);
    titlebar.append(title, controls);
  
    titlebar.addEventListener("mousedown", event => startDrag(event, windowId));
  
    const header = document.createElement("div");
    header.className = "chat-header";
    header.textContent = "🌍 Everyone can chat here!";
  
    const messages = document.createElement("div");
    messages.className = "chat-messages";
    messages.id = "publicRoomMessages";
  
    const compose = document.createElement("form");
    compose.className = "chat-compose";
  
    const input = document.createElement("input");
    input.placeholder = "Message everyone...";
    input.maxLength = 1000;
    input.autocomplete = "off";
  
    const send = document.createElement("button");
    send.type = "submit";
    send.textContent = "Send";
  
    compose.append(input, send);
  
    addVoiceControls(compose, async audioData => {
      await sendPublicMessage("", audioData);
    });

    addMediaControls(compose, async media => {
      return await sendPublicMessage("", "", media);
    });
  
    compose.addEventListener("submit", async event => {
      event.preventDefault();
  
      const value = input.value.trim();
      if (!value) return;
  
      input.value = "";
      send.disabled = true;
  
      try {
        await sendPublicMessage(value);
      } finally {
        send.disabled = false;
        input.focus();
      }
    });
  
    win.append(titlebar, header, messages, compose);
    $("chatWindows").appendChild(win);
  }
  
  /* =========================================
     PUBLIC ROOM REALTIME
  ========================================= */
  
  function listenToPublicRoom() {
    if (!currentUser || publicRoomUnsubscribe) return;
  
    let firstSnapshot = true;
    publicRoomUnsubscribe = db.collection("rooms")
      .doc("public")
      .collection("messages")
      .orderBy("createdAt", "asc")
      .limit(200)
      .onSnapshot(snapshot => {
        if (!firstSnapshot) {
          const incoming = snapshot.docChanges().some(change =>
            change.type === "added" && change.doc.data().senderId !== currentUser?.uid
          );
          if (incoming) playSound("incoming");
        }
        firstSnapshot = false;
        renderPublicMessages(snapshot.docs);
      }, error => {
        console.error("Public room listener error:", error);
  
        const container = $("publicRoomMessages");
  
        if (container) {
          container.innerHTML = "";
          const notice = document.createElement("p");
          notice.textContent = "Could not load Public Room. Check Firestore Rules.";
          container.appendChild(notice);
        }
  
        if (publicRoomUnsubscribe) {
          publicRoomUnsubscribe();
          publicRoomUnsubscribe = null;
        }
      });
  }
  
  function renderPublicMessages(docs) {
    const container = $("publicRoomMessages");
    if (!container) return;
  
    container.innerHTML = "";
  
    if (docs.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "Welcome to Messa Public Room! Start the conversation.";
      empty.style.textAlign = "center";
      empty.style.padding = "20px";
      container.appendChild(empty);
      return;
    }
  
    docs.forEach(doc => {
      const msg = doc.data();
  
      const bubble = document.createElement("div");
      bubble.className = "message " +
        (msg.senderId === currentUser.uid ? "mine" : "theirs");
  
      const author = document.createElement("strong");
  
      if (msg.senderId === currentUser.uid) {
        author.textContent = "You";
      } else {
        author.textContent = `${msg.senderAvatar || "👤"} ${msg.senderName || "Guest"}`;
      }
  
      addMessageContent(bubble, msg);
  
      const time = document.createElement("small");
  
      if (msg.createdAt?.toDate) {
        time.textContent = msg.createdAt.toDate().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit"
        });
      } else {
        time.textContent = "Sending...";
      }
  
      bubble.prepend(author);
      bubble.appendChild(time);
      container.appendChild(bubble);
    });
  
    container.scrollTop = container.scrollHeight;
  }
  
  /* =========================================
     SEND PUBLIC MESSAGE
  ========================================= */
  
  async function sendPublicMessage(text, audioData = "", media = null) {
    if (!currentUser || !userData) return;
    if (!text && !audioData && !media) return;
  
    try {
      const message = {
        senderId: currentUser.uid,
        senderName: userData.displayName || userData.username,
        senderAvatar: userData.avatar || "👤",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };
  
      if (media) {
        Object.assign(message, media);
      } else if (audioData) {
        message.audioData = audioData;
      } else {
        message.text = text;
      }
  
      await db.collection("rooms")
        .doc("public")
        .collection("messages")
        .add(message);
  
      playSound("message");
      return true;
  
    } catch (error) {
      console.error(error);
      playSound("error");
      alert("Public message could not be sent: " + error.message);
      return false;
    }
  }
  
  /* =========================================
     WINDOWS
  ========================================= */
  
  function openWindow(id) {
    const win = $(id);
    if (!win) return;
  
    minimizedWindows.delete(id);
    win.classList.remove("hidden");
  
    zIndex++;
    win.style.zIndex = zIndex;
    activeWindow = id;

    if (document.body.classList.contains("mobile-mode") &&
        (id.startsWith("chat_") || id === "publicRoomWindow")) {
      document.body.classList.add("mobile-chat-open");
      const header = win.querySelector(".chat-header");
      if (header && !header.querySelector(".mobile-chat-back")) {
        const back = document.createElement("button");
        back.type = "button";
        back.className = "mobile-chat-back";
        back.setAttribute("aria-label", "Kembali ke daftar chat");
        back.textContent = "‹";
        back.addEventListener("click", () => closeWindow(id));
        header.insertBefore(back, header.firstChild);
      }
    }

    updateTaskbar();
  }
  
  function closeWindow(id) {
    const win = $(id);
    if (!win) return;
  
    win.classList.add("hidden");
    minimizedWindows.delete(id);
  
    if (id.startsWith("chat_")) {
      const uid = id.substring(5);
      stopMessageListener(uid);
  
      if (selectedContact === uid) {
        selectedContact = null;
        renderContacts();
      }
    }
  
    if (id === "publicRoomWindow" && publicRoomUnsubscribe) {
      publicRoomUnsubscribe();
      publicRoomUnsubscribe = null;
    }
  
    if (activeWindow === id) activeWindow = null;

    if (id.startsWith("chat_") || id === "publicRoomWindow") {
      const anotherOpenChat = Array.from(document.querySelectorAll(".chat-window"))
        .some(chat => chat.id !== id && !chat.classList.contains("hidden"));
      if (!anotherOpenChat) document.body.classList.remove("mobile-chat-open");
    }

    updateTaskbar();
  }
  
  function minimizeWindow(id) {
    const win = $(id);
    if (!win) return;
  
    win.classList.add("hidden");
    minimizedWindows.add(id);
  
    if (activeWindow === id) activeWindow = null;
  
    updateTaskbar();
  }
  
  function toggleMaximize(id) {
    const win = $(id);
    if (!win) return;
  
    if (win.dataset.maximized === "true") {
      win.style.left = win.dataset.oldLeft;
      win.style.top = win.dataset.oldTop;
      win.style.width = win.dataset.oldWidth;
      win.style.height = win.dataset.oldHeight;
      win.dataset.maximized = "false";
  
    } else {
      win.dataset.oldLeft = win.style.left || win.offsetLeft + "px";
      win.dataset.oldTop = win.style.top || win.offsetTop + "px";
      win.dataset.oldWidth = win.style.width || win.offsetWidth + "px";
      win.dataset.oldHeight = win.style.height || win.offsetHeight + "px";
  
      win.style.left = "5px";
      win.style.top = "5px";
      win.style.width = "calc(100vw - 10px)";
      win.style.height = "calc(100vh - 46px)";
      win.dataset.maximized = "true";
    }
  
    openWindow(id);
  }
  
  function startDrag(event, id) {
    if (event.button !== 0) return;
  
    const win = $(id);
  
    if (!win || win.dataset.maximized === "true") return;
    if (event.target.closest(".window-controls")) return;
  
    event.preventDefault();
    openWindow(id);
  
    const startX = event.clientX;
    const startY = event.clientY;
    const initialLeft = win.offsetLeft;
    const initialTop = win.offsetTop;
  
    function move(e) {
      win.style.left = Math.max(0, initialLeft + e.clientX - startX) + "px";
      win.style.top = Math.max(0, initialTop + e.clientY - startY) + "px";
    }
  
    function stop() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", stop);
    }
  
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", stop);
  }
  
  function updateTaskbar() {
    const taskbar = $("taskbarApps");
    taskbar.innerHTML = "";
  
    document.querySelectorAll(".window").forEach(win => {
      const title = win.querySelector(".titlebar span")?.textContent;
      if (!title) return;
  
      const button = document.createElement("button");
      button.className = "taskbar-app";
  
      if (!win.classList.contains("hidden") && win.id === activeWindow) {
        button.classList.add("active");
      }
  
      button.textContent = title;
  
      button.addEventListener("click", () => {
        if (win.classList.contains("hidden")) {
          openWindow(win.id);
        } else if (win.id === activeWindow) {
          minimizeWindow(win.id);
        } else {
          openWindow(win.id);
        }
      });
  
      taskbar.appendChild(button);
    });
  }
  
  /* =========================================
     START MENU
  ========================================= */
  
  function toggleStart(force) {
    const menu = $("startMenu");
    if (!menu) return;

    const willOpen = typeof force === "boolean"
      ? force
      : menu.classList.contains("hidden");

    menu.classList.toggle("hidden", !willOpen);
    menu.classList.toggle("show", willOpen);
    document.body.classList.toggle("start-screen-open", willOpen);
    playSound(willOpen ? "startOpen" : "startClose");
  }
  
  /* =========================================
     THEMES
  ========================================= */
  
  function setTheme(theme = "win8") {
    // Messa now uses one consistent Windows 8.1 Metro interface.
    document.body.classList.remove("theme-yahoo", "theme-xp", "theme-silver");
    document.body.classList.add("theme-win8");
    settings.theme = "win8";
    saveSettings();
  }
  
  function applyWallpaper(enabled) {
    const desktop = $("desktop");
    if (!desktop) return;
    desktop.classList.toggle("wallpaper-off", !enabled);
    const toggle = $("wallpaperToggle");
    if (toggle) toggle.checked = enabled;
  }

  function toggleWallpaper(enabled) {
    settings.wallpaper = Boolean(enabled);
    applyWallpaper(settings.wallpaper);
    saveSettings();
  }

  function applySettings() {
    // Replace any previously saved XP/MSN/Yahoo theme with Windows 8.1.
    settings.theme = "win8";
    saveSettings();
    setTheme("win8");
    if (typeof settings.wallpaper !== "boolean") settings.wallpaper = true;
    applyWallpaper(settings.wallpaper);
    $("soundToggle").checked = settings.sound !== false;
    settings.soundVolume = Number.isFinite(Number(settings.soundVolume)) ? Math.max(0, Math.min(100, Number(settings.soundVolume))) : 80;
    settings.soundEvents = Object.assign({ startup: true, interface: true, sent: true, received: true, alerts: true }, settings.soundEvents || {});
    $("soundVolume").value = String(settings.soundVolume);
    $("soundVolumeValue").value = settings.soundVolume + "%";
    $("soundVolumeValue").textContent = settings.soundVolume + "%";
    for (const name of ["startup", "interface", "sent", "received", "alerts"]) {
      $("sound" + name[0].toUpperCase() + name.slice(1)).checked = settings.soundEvents[name] !== false;
    }
    saveSettings();
  }
  
  /* =========================================
     SOUND
  ========================================= */
  
  let startupAudio = null;
  let startupSoundArmed = false;

  function getWindowsStartupAudio() {
    if (!startupAudio) {
      startupAudio = new Audio("./sounds/windows-8.1.mp3?v=20261218");
      startupAudio.preload = "auto";
      startupAudio.volume = (Number(settings.soundVolume ?? 80) / 100);
      startupAudio.setAttribute("playsinline", "");
    }
    return startupAudio;
  }

  async function playWindowsSound() {
    if (settings.sound === false || (settings.soundEvents && settings.soundEvents.startup === false && !window.messaSoundTestOverride)) return false;

    try {
      const audio = getWindowsStartupAudio();
      audio.volume = Math.max(0, Math.min(1, Number(settings.soundVolume ?? 80) / 100));
      audio.pause();
      audio.currentTime = 0;
      await audio.play();
      startupSoundPlayed = true;
      document.removeEventListener("pointerdown", playStartupAfterGesture);
      document.removeEventListener("keydown", playStartupAfterGesture);
      startupSoundArmed = false;
      return true;
    } catch (error) {
      console.warn("Windows 8.1 MP3 could not play. Check sounds/windows-8.1.mp3:", error);
      return false;
    }
  }

  function playStartupAfterGesture() {
    if (settings.sound !== false && (!settings.soundEvents || settings.soundEvents.startup !== false) && !startupSoundPlayed) {
      playWindowsSound();
    }
  }

  function armWindowsStartupSound() {
    if (startupSoundPlayed || settings.sound === false || (settings.soundEvents && settings.soundEvents.startup === false) || startupSoundArmed) return;

    // Browsers block autoplay. Wait for the next real user interaction.
    startupSoundArmed = true;
    document.addEventListener("pointerdown", playStartupAfterGesture);
    document.addEventListener("keydown", playStartupAfterGesture);
  }

  function toggleSound(enabled) {
    settings.sound = enabled;
    saveSettings();
    const status = $("soundPanelStatus");
    if (status) status.textContent = enabled ? "Sounds enabled. Use Test Windows 8.1 Sound to preview." : "All sound effects are muted.";
    if (enabled) {
      playWindowsSound();
      armWindowsStartupSound();
    } else if (startupAudio) {
      startupAudio.pause();
      startupAudio.currentTime = 0;
    }
  }

  function setSoundVolume(value) {
    settings.soundVolume = Math.max(0, Math.min(100, Number(value) || 0));
    saveSettings();
    const output = $("soundVolumeValue");
    if (output) { output.value = settings.soundVolume + "%"; output.textContent = settings.soundVolume + "%"; }
    if (startupAudio) startupAudio.volume = settings.soundVolume / 100;
  }

  function toggleSoundOption(name, enabled) {
    settings.soundEvents = Object.assign({ startup: true, interface: true, sent: true, received: true, alerts: true }, settings.soundEvents || {});
    settings.soundEvents[name] = Boolean(enabled);
    saveSettings();
    if (name === "startup" && enabled) armWindowsStartupSound();
    const status = $("soundPanelStatus");
    if (status) status.textContent = "Sound preference saved on this device.";
  }

  function testMessaSound() {
    if (settings.sound === false) {
      const status = $("soundPanelStatus");
      if (status) status.textContent = "Enable sounds first to play the test.";
      return;
    }
    window.messaSoundTestOverride = true;
    playWindowsSound().finally(() => { window.messaSoundTestOverride = false; });
    const status = $("soundPanelStatus");
    if (status) status.textContent = "Playing Windows 8.1 MP3 preview…";
  }

  function playSound(type = "message") {
    if (settings.sound === false) return;
    const eventGroup = ({ startOpen: "interface", startClose: "interface", message: "sent", incoming: "received", status: "alerts", error: "alerts", startup: "startup" })[type] || "sent";
    if (settings.soundEvents && settings.soundEvents[eventGroup] === false) return;

    try {
      const AudioClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioClass) return;

      audioContext ||= new AudioClass();
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});

      const patterns = {
        startOpen:  [{ f: 523, d: 0.07, t: 0 }, { f: 784, d: 0.10, t: 0.065 }],
        startClose: [{ f: 784, d: 0.06, t: 0 }, { f: 523, d: 0.09, t: 0.055 }],
        message:    [{ f: 660, d: 0.07, t: 0 }, { f: 880, d: 0.10, t: 0.08 }],
        incoming:   [{ f: 880, d: 0.08, t: 0 }, { f: 1175, d: 0.13, t: 0.10 }],
        status:     [{ f: 740, d: 0.10, t: 0 }],
        error:      [{ f: 240, d: 0.16, t: 0 }],
        startup:    [{ f: 392, d: 0.10, t: 0 }, { f: 523, d: 0.10, t: 0.11 }, { f: 659, d: 0.16, t: 0.22 }]
      };
      const notes = patterns[type] || patterns.message;

      notes.forEach(note => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const at = audioContext.currentTime + note.t;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(note.f, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.065 * (Number(settings.soundVolume ?? 80) / 100), at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + note.d);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(at);
        oscillator.stop(at + note.d + 0.015);
      });
    } catch (error) {
      console.warn("Sound unavailable:", error);
    }
  }

  /* =========================================
     CLOCK
  ========================================= */
  
  function updateClock() {
    $("clock").textContent = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  
  setInterval(updateClock, 1000);
  
  // Escape closes the full-screen Start Screen, just like leaving Windows Start.
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !$("startMenu")?.classList.contains("hidden")) {
      toggleStart(false);
    }
  });

  /* =========================================
     INITIALIZATION
  ========================================= */
  
  updateClock();
  showAuth("login");
  
