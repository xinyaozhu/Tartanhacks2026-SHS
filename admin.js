import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  collection
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

import { entropyProducts, scottysMarketProducts } from "./storeProductsData.js";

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

const GLOBAL_STORES_REF = doc(db, "stores", "products");

function setText(el, msg) { if (el) el.textContent = msg || ""; }
function show(el) { if (el) el.classList.remove("hidden"); }
function hide(el) { if (el) el.classList.add("hidden"); }

async function getGlobalStoreData() {
  const snap = await getDoc(GLOBAL_STORES_REF);
  const data = snap.exists() ? snap.data() : {};
  const entropy = (data.entropy && data.entropy.length) ? data.entropy : [...entropyProducts];
  const scottysMarket = (data.scottysMarket && data.scottysMarket.length) ? data.scottysMarket : [...scottysMarketProducts];
  return { entropy, scottysMarket };
}

async function saveStoreProducts(storeKey, products) {
  const data = await getGlobalStoreData();
  data[storeKey] = [...(products || [])];
  await setDoc(GLOBAL_STORES_REF, data, { merge: true });
}

function parseUploadText(text) {
  return text
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

let storeData = { entropy: [], scottysMarket: [] };

function renderStoreList(listEl, products, storeKey) {
  if (!listEl) return;
  listEl.innerHTML = "";
  (products || []).forEach((name) => {
    const li = document.createElement("li");
    li.textContent = name;
    const delBtn = document.createElement("button");
    delBtn.textContent = "Remove";
    delBtn.className = "btn btn-secondary btn-small";
    delBtn.type = "button";
    delBtn.addEventListener("click", () => {
      storeData[storeKey] = storeData[storeKey].filter((p) => p !== name);
      renderStoreList(listEl, storeData[storeKey], storeKey);
    });
    li.appendChild(document.createTextNode(" "));
    li.appendChild(delBtn);
    listEl.appendChild(li);
  });
}

function wireStore(storeKey, listId, newItemId, addBtnId, fileId, saveBtnId) {
  const listEl = document.getElementById(listId);
  const newItemEl = document.getElementById(newItemId);
  const addBtn = document.getElementById(addBtnId);
  const fileEl = document.getElementById(fileId);
  const saveBtn = document.getElementById(saveBtnId);
  const adminMsg = document.getElementById("adminMsg");
  if (!listEl) return;

  if (addBtn && newItemEl) {
    addBtn.addEventListener("click", () => {
      const name = newItemEl.value.trim();
      if (!name) return;
      if (!storeData[storeKey].includes(name)) storeData[storeKey].push(name);
      newItemEl.value = "";
      renderStoreList(listEl, storeData[storeKey], storeKey);
    });
  }
  if (fileEl) {
    fileEl.addEventListener("change", () => {
      const file = fileEl.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseUploadText(reader.result);
        storeData[storeKey] = [...new Set(parsed)];
        renderStoreList(listEl, storeData[storeKey], storeKey);
        fileEl.value = "";
      };
      reader.readAsText(file);
    });
  }
  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      setText(adminMsg, "");
      try {
        await saveStoreProducts(storeKey, storeData[storeKey]);
        setText(adminMsg, "Saved!");
      } catch (e) {
        setText(adminMsg, e.message);
      }
    });
  }
}

const adminCard = document.getElementById("adminCard");
const adminLoginPrompt = document.getElementById("adminLoginPrompt");
const adminSignOutBtn = document.getElementById("adminSignOutBtn");
const adminCurrentUidEl = document.getElementById("adminCurrentUid");
const adminCopyUidBtn = document.getElementById("adminCopyUidBtn");

adminSignOutBtn?.addEventListener("click", () => signOut(auth));

adminCopyUidBtn?.addEventListener("click", () => {
  const uid = adminCurrentUidEl?.textContent?.trim();
  if (!uid || uid === "-") return;
  navigator.clipboard.writeText(uid).then(() => {
    adminCopyUidBtn.textContent = "已复制!";
    setTimeout(() => { adminCopyUidBtn.textContent = "复制 UID"; }, 2000);
  }).catch(() => { adminCopyUidBtn.textContent = "复制失败"; });
});

async function loadAdminRequests() {
  const tbody = document.getElementById("adminRequestListBody");
  if (!tbody) return;
  try {
    const snap = await getDocs(collection(db, "itemRequests"));
    if (snap.empty) {
      tbody.innerHTML = '<tr><td colspan="4" class="muted">No requests yet.</td></tr>';
      return;
    }
    const rows = [];
    snap.forEach((d) => {
      const data = d.data();
      const created = data.createdAt?.toDate?.();
      const timeStr = created ? created.toLocaleString() : "-";
      const itemName = (data.itemName || "").trim();
      const store = data.preferredStore || "-";
      rows.push(`<tr data-id="${d.id}">
        <td>${escapeHtmlAdmin(itemName)}</td>
        <td>${escapeHtmlAdmin(store)}</td>
        <td>${escapeHtmlAdmin(timeStr)}</td>
        <td><button type="button" class="btn btn-secondary btn-small admin-delete-request">Delete</button></td>
      </tr>`);
    });
    tbody.innerHTML = rows.join("");
    tbody.querySelectorAll(".admin-delete-request").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tr = btn.closest("tr");
        const id = tr?.dataset?.id;
        if (!id) return;
        if (!confirm("Delete this request?")) return;
        try {
          await deleteDoc(doc(db, "itemRequests", id));
          tr.remove();
        } catch (e) {
          setText(document.getElementById("adminMsg"), e.message || "Delete failed. Admin only.");
        }
      });
    });
  } catch (e) {
    tbody.innerHTML = '<tr><td colspan="4" class="muted">Could not load.</td></tr>';
  }
}

function escapeHtmlAdmin(s) {
  const div = document.createElement("div");
  div.textContent = String(s);
  return div.innerHTML;
}

onAuthStateChanged(auth, async (user) => {
  if (user) {
    hide(adminLoginPrompt);
    show(adminCard);
    if (adminCurrentUidEl) adminCurrentUidEl.textContent = user.uid;
    try {
      storeData = await getGlobalStoreData();
      renderStoreList(document.getElementById("entropyList"), storeData.entropy, "entropy");
      renderStoreList(document.getElementById("scottysList"), storeData.scottysMarket, "scottysMarket");
      loadAdminRequests();
    } catch (e) {
      setText(document.getElementById("adminMsg"), e.message);
    }
  } else {
    show(adminLoginPrompt);
    hide(adminCard);
    if (!window.location.pathname.endsWith("admin.html")) return;
    // Optional: redirect to main after 2s
    // setTimeout(() => { window.location.href = "mainPage.html"; }, 2000);
  }
});

wireStore("entropy", "entropyList", "entropyNewItem", "entropyAddBtn", "entropyFile", "entropySaveBtn");
wireStore("scottysMarket", "scottysList", "scottysNewItem", "scottysAddBtn", "scottysFile", "scottysSaveBtn");