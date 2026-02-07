import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  arrayUnion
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

let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  const msgEl = document.getElementById("authMsg");
  if (msgEl) {
    msgEl.textContent = "加载失败: " + (e && e.message ? e.message : String(e));
    msgEl.style.color = "#c00";
  }
  auth = null;
  db = null;
}

// ---- UI wiring (expects elements in index.html) ----
const emailEl = document.getElementById("email");
const passEl = document.getElementById("password");
const signUpBtn = document.getElementById("signUpBtn");
const signInBtn = document.getElementById("signInBtn");
const signOutBtn = document.getElementById("signOutBtn");

const authCard = document.getElementById("authCard");
const appCard = document.getElementById("appCard");
const authMsg = document.getElementById("authMsg");
const appMsg = document.getElementById("appMsg");
const userLine = document.getElementById("userLine");

const itemsInput = document.getElementById("itemsInput");
const saveBtn = document.getElementById("saveBtn");
const itemsList = document.getElementById("itemsList");

function setText(el, msg) { if (el) el.textContent = msg || ""; }
function show(el) { if (el) el.classList.remove("hidden"); }
function hide(el) { if (el) el.classList.add("hidden"); }

function renderItems(items) {
  if (!itemsList) return;
  itemsList.innerHTML = "";
  (items || []).forEach((it) => {
    const li = document.createElement("li");
    li.textContent = it;
    itemsList.appendChild(li);
  });
}

async function ensureUserDoc(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) await setDoc(ref, { items: [] });
  return ref;
}

async function loadItems(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  const data = snap.exists() ? snap.data() : { items: [] };
  renderItems(data.items || []);
}

async function addItems(uid, items) {
  const ref = await ensureUserDoc(uid);
  for (const item of items) {
    await updateDoc(ref, { items: arrayUnion(item) });
  }
}

// ---- Buttons ----
if (signUpBtn) {
  signUpBtn.addEventListener("click", async () => {
    setText(authMsg, "");
    if (!auth) {
      setText(authMsg, "请用本地服务器打开此页（运行 python3 -m http.server 8000 后访问 http://localhost:8000）");
      return;
    }
    try {
      await createUserWithEmailAndPassword(auth, emailEl.value.trim(), passEl.value);
      setText(authMsg, "Account created!");
    } catch (e) {
      setText(authMsg, e.message);
    }
  });
}

if (signInBtn) {
  signInBtn.addEventListener("click", async () => {
    setText(authMsg, "");
    if (!auth) {
      setText(authMsg, "请用本地服务器打开此页（运行 python3 -m http.server 8000 后访问 http://localhost:8000）");
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, emailEl.value.trim(), passEl.value);
      setText(authMsg, "Signed in!");
    } catch (e) {
      setText(authMsg, e.message);
    }
  });
}

if (signOutBtn && auth) {
  signOutBtn.addEventListener("click", () => signOut(auth));
}

if (saveBtn) {
  saveBtn.addEventListener("click", async () => {
    setText(appMsg, "");
    const user = auth.currentUser;
    if (!user) return;

    const raw = (itemsInput?.value || "").trim();
    if (!raw) return setText(appMsg, "Type items first.");

    const items = raw.split(",").map(s => s.trim()).filter(Boolean);

    try {
      await addItems(user.uid, items);
      if (itemsInput) itemsInput.value = "";
      await loadItems(user.uid);
      setText(appMsg, "Saved!");
    } catch (e) {
      setText(appMsg, e.message);
    }
  });
}

// ---- Auto UI switch: when logged in, 立即跳转到主页面 ----
if (auth) {
  onAuthStateChanged(auth, (user) => {
    setText(authMsg, "");
    setText(appMsg, "");
    if (user) {
      // 先跳转，不等待 ensureUserDoc（mainPage 会再创建/加载用户数据）
      window.location.replace("mainPage.html");
      return;
    }
    show(authCard);
    hide(appCard);
    setText(userLine, "");
    renderItems([]);
  });
}
