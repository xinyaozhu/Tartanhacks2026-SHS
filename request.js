import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD-P8bDw7mLE5X8Id3wTim-snWHF47hrPk",
  authDomain: "tartanhacks-5c189.firebaseapp.com",
  projectId: "tartanhacks-5c189",
  storageBucket: "tartanhacks-5c189.firebasestorage.app",
  messagingSenderId: "122423088485",
  appId: "1:122423088485:web:d5de857b58d995dafa7d8c",
  measurementId: "G-JT5DQ6NVXP"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const topSignOutBtn = document.getElementById("topSignOutBtn");
const requestForm = document.getElementById("requestForm");
const submitBtn = document.getElementById("submitBtn");
const requestMsg = document.getElementById("requestMsg");

function setText(el, msg) {
  if (el) el.textContent = msg || "";
}

function show(el) {
  if (el) el.classList.remove("hidden");
}

function hide(el) {
  if (el) el.classList.add("hidden");
}

// Sign in anonymously so unauthenticated users can still submit requests
async function ensureAuth() {
  const user = auth.currentUser;
  if (user) return user;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (e) {
    console.warn("Anonymous sign-in failed:", e);
    return null;
  }
}

async function submitRequest(e) {
  e.preventDefault();
  setText(requestMsg, "");

  const itemName = document.getElementById("itemName")?.value?.trim();
  const preferredStore = document.getElementById("preferredStore")?.value?.trim() || "";
  const notes = document.getElementById("notes")?.value?.trim() || "";

  if (!itemName) {
    setText(requestMsg, "Please enter an item name.");
    return;
  }

  submitBtn.disabled = true;
  setText(requestMsg, "Submitting...");

  try {
    const user = await ensureAuth();
    if (!user) {
      setText(requestMsg, "Unable to submit. Please try again or sign in.");
      submitBtn.disabled = false;
      return;
    }

    const docRef = await addDoc(collection(db, "itemRequests"), {
      itemName,
      preferredStore: preferredStore || null,
      notes: notes || null,
      createdAt: serverTimestamp(),
      userId: user.uid,
      userEmail: user.email || null,
      isAnonymous: user.isAnonymous
    });

    requestForm.reset();
    setText(requestMsg, "Saved! Your request is in Firestore (ID: " + docRef.id + "). It will stay until an admin deletes it.");
    submitBtn.disabled = false;
  } catch (err) {
    const msg = err.message || "Failed to submit.";
    let hint = "";
    if (msg.includes("permission") || msg.includes("Permission") || msg.includes("insufficient")) {
      hint = " Check: 1) Firebase Console > Firestore > Rules — deploy rules that allow create on itemRequests. 2) Authentication > Sign-in method — enable Anonymous.";
    }
    setText(requestMsg, msg + hint);
    submitBtn.disabled = false;
  }
}

// 表格数据来自 Firestore 全部 itemRequests，一直保留直到 admin 删除
let lastRequestStatsRows = null;

function renderRequestStats(snap) {
  const tbody = document.getElementById("requestStatsBody");
  if (!tbody) return;
  const counts = {};
  snap.forEach((doc) => {
    const name = (doc.data().itemName || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (!counts[key]) counts[key] = { displayName: name, count: 0 };
    counts[key].count++;
  });
  const rows = Object.values(counts)
    .sort((a, b) => b.count - a.count)
    .map(({ displayName, count }) => `<tr><td>${escapeHtml(displayName)}</td><td>${count}</td></tr>`);
  // 有数据时更新并记住；无数据时只有从未有过数据才显示「暂无」，否则保留上次表格
  if (rows.length > 0) {
    lastRequestStatsRows = rows;
    tbody.innerHTML = rows.join("");
  } else {
    if (lastRequestStatsRows != null) {
      tbody.innerHTML = lastRequestStatsRows.join("");
    } else {
      tbody.innerHTML = '<tr><td colspan="2" class="muted">No requests yet.</td></tr>';
    }
  }
}

function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

if (requestForm) {
  requestForm.addEventListener("submit", submitRequest);
}

function subscribeRequestStats() {
  const tbody = document.getElementById("requestStatsBody");
  if (!tbody) return;
  return onSnapshot(collection(db, "itemRequests"), (snap) => {
    renderRequestStats(snap);
  }, (err) => {
    const msg = err && err.message ? err.message : "Could not load statistics.";
    const hint = (msg.includes("permission") || msg.includes("Permission") || msg.includes("insufficient"))
      ? " 请到 Firebase 控制台：1) 身份验证 → 登录方式 → 启用「匿名」；2) Firestore → 规则 → 发布 firestore.rules 中的规则。"
      : "";
    tbody.innerHTML = '<tr><td colspan="2" class="muted">' + escapeHtml(msg) + hint + '</td></tr>';
  });
}

ensureAuth().then(() => {
  const tbody = document.getElementById("requestStatsBody");
  if (tbody) tbody.innerHTML = '<tr><td colspan="2" class="muted">Loading...</td></tr>';
  subscribeRequestStats();
});

if (topSignOutBtn) {
  topSignOutBtn.addEventListener("click", () => signOut(auth));
}

onAuthStateChanged(auth, (user) => {
  if (!user && window.location.href.includes("request")) window.location.replace("index.html");
});
