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
  arrayUnion,
  arrayRemove
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

import {
  entropyProducts,
  scottysMarketProducts,
  entropyFull,
  entropyCurrent,
  scottysFull,
  scottysCurrent
} from "./storeProductsData.js";
import { entropyStockProducts, scottysStockProducts } from "./storeStockData.js";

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


// ---- UI wiring (expects elements in index.html) ----
const emailEl = document.getElementById("email");
const passEl = document.getElementById("password");
const signUpBtn = document.getElementById("signUpBtn");
const signInBtn = document.getElementById("signInBtn");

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

function renderItems(items, uid = null) {
  if (!itemsList) return;
  itemsList.innerHTML = "";
  (items || []).forEach((it) => {
    const li = document.createElement("li");
    li.textContent = it;
    if (uid) {
      const delBtn = document.createElement("button");
      delBtn.textContent = "Delete";
      delBtn.className = "btn btn-secondary btn-small";
      delBtn.type = "button";
      delBtn.addEventListener("click", async () => {
        try {
          await removeItem(uid, it);
          await loadItems(uid);
        } catch (e) {
          setText(appMsg, e.message);
        }
      });
      li.appendChild(document.createTextNode(" "));
      li.appendChild(delBtn);
    }
    itemsList.appendChild(li);
  });
}
const topSignOutBtn = document.getElementById("topSignOutBtn");
const brandText = document.getElementById("brandText");

if (topSignOutBtn) {
  topSignOutBtn.addEventListener("click", async () => {
    await signOut(auth);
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
  renderItems(data.items || [], uid);
}

async function addItems(uid, items) {
  const ref = await ensureUserDoc(uid);
  for (const item of items) {
    await updateDoc(ref, { items: arrayUnion(item) });
  }
}

async function removeItem(uid, item) {
  const ref = doc(db, "users", uid);
  await updateDoc(ref, { items: arrayRemove(item) });
}

// ---- Store product lists (GLOBAL - ENTROPY+, Scotty's Market), read-only for customers ----
const GLOBAL_STORES_REF = doc(db, "stores", "products");

async function getGlobalStoreData() {
  try {
    const snap = await getDoc(GLOBAL_STORES_REF);
    const data = snap.exists() ? snap.data() : {};
    const entropyFullList = (data.entropyFull && data.entropyFull.length) ? data.entropyFull : (data.entropy && data.entropy.length) ? data.entropy : entropyFull;
    const entropyCurrentList = (data.entropyCurrent && data.entropyCurrent.length) ? data.entropyCurrent : (data.entropy && data.entropy.length) ? data.entropy : entropyCurrent;
    const scottysFullList = (data.scottysFull && data.scottysFull.length) ? data.scottysFull : (data.scottysMarket && data.scottysMarket.length) ? data.scottysMarket : scottysFull;
    const scottysCurrentList = (data.scottysCurrent && data.scottysCurrent.length) ? data.scottysCurrent : (data.scottysMarket && data.scottysMarket.length) ? data.scottysMarket : scottysCurrent;
    return {
      entropyFull: entropyFullList,
      entropyCurrent: entropyCurrentList,
      scottysFull: scottysFullList,
      scottysCurrent: scottysCurrentList
    };
  } catch (e) {
    return {
      entropyFull,
      entropyCurrent,
      scottysFull,
      scottysCurrent
    };
  }
}

/** Returns { status: 'in_stock'|'out_of_stock'|'not_sold', storesInStock: string[], message: string, matches: { product, stores }[] } */
function searchStoreProductsWithStatus(entropyFull, entropyCurrent, scottysFull, scottysCurrent, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return { status: null, storesInStock: [], message: "", matches: [] };

  const allFull = [...new Set([...entropyFull, ...scottysFull])];
  const matches = allFull.filter(p => p && p.toLowerCase().includes(q));
  const seen = new Set();
  const uniqueMatches = [];
  matches.forEach(p => {
    const key = p.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const inEntropyCurrent = entropyCurrent.some(x => x.toLowerCase() === key);
    const inScottyCurrent = scottysCurrent.some(x => x.toLowerCase() === key);
    const inEntropyFull = entropyFull.some(x => x.toLowerCase() === key);
    const inScottyFull = scottysFull.some(x => x.toLowerCase() === key);
    const stores = [];
    if (inEntropyCurrent) stores.push("ENTROPY+");
    if (inScottyCurrent) stores.push("Scotty's Market");
    uniqueMatches.push({ product: p, inEntropyCurrent, inScottyCurrent, inEntropyFull, inScottyFull, stores });
  });

  const anyInStockEntropy = uniqueMatches.some(m => m.inEntropyCurrent);
  const anyInStockScotty = uniqueMatches.some(m => m.inScottyCurrent);
  const anyInFullEntropy = uniqueMatches.some(m => m.inEntropyFull);
  const anyInFullScotty = uniqueMatches.some(m => m.inScottyFull);

  const storesInStock = [];
  if (anyInStockEntropy) storesInStock.push("ENTROPY+");
  if (anyInStockScotty) storesInStock.push("Scotty's Market");

  let status, message;
  if (storesInStock.length > 0) {
    status = "in_stock";
    message = "Available at: " + storesInStock.join(", ");
  } else if (anyInFullEntropy || anyInFullScotty) {
    status = "out_of_stock";
    const where = [];
    if (anyInFullEntropy) where.push("ENTROPY+");
    if (anyInFullScotty) where.push("Scotty's Market");
    message = "Out of stock (normally sold at " + where.join(", ") + ")";
  } else {
    status = "not_sold";
    message = "CMU don't sell this.";
  }

  const matchList = uniqueMatches.map(m => ({ product: m.product, stores: m.stores }));
  return { status, storesInStock, message, matches: matchList };
}

// ---- Buttons ----
if (signUpBtn) {
  signUpBtn.addEventListener("click", async () => {
    setText(authMsg, "");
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
    try {
      await signInWithEmailAndPassword(auth, emailEl.value.trim(), passEl.value);
      setText(authMsg, "Signed in!");
    } catch (e) {
      setText(authMsg, e.message);
    }
  });
}


if (saveBtn) {
  saveBtn.addEventListener("click", async () => {
    setText(appMsg, "");
    const user = auth.currentUser;
    if (!user) {
        alert("Please sign in to save your inventory.");
        return;
    }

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

// Global store data: 先用本地数据，搜索立即可用；Firestore 后台更新
let storeData = { entropyFull, entropyCurrent, scottysFull, scottysCurrent };

function parsePrice(productStr) {
  if (!productStr) return null;
  const m = String(productStr).match(/\(\$?([\d.]+)\)/);
  return m ? parseFloat(m[1]) : null;
}

function stripPriceFromName(productStr) {
  if (!productStr) return productStr;
  return String(productStr).replace(/\s*\(\$?[\d.]+\)\s*$/, "").trim();
}

function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

function renderSearchResults(resultsEl, searchResult, showPrices = false) {
  if (!resultsEl) return;
  resultsEl.innerHTML = "";
  if (!searchResult || searchResult.status == null) {
    resultsEl.textContent = "Type to search (e.g. milk, ramen).";
    return;
  }
  const statusRow = document.createElement("div");
  statusRow.className = "result-status result-status--" + searchResult.status;
  statusRow.textContent = searchResult.message;
  resultsEl.appendChild(statusRow);
  if (searchResult.matches && searchResult.matches.length > 0) {
    searchResult.matches.forEach(({ product, stores }) => {
      const row = document.createElement("div");
      row.className = "result-row" + (showPrices ? " stock-result-row" : "");
      const price = parsePrice(product);
      const priceStr = price != null ? `$${price.toFixed(2)}` : "—";
      const productName = stripPriceFromName(product);
      const storeBadge = stores.length ? stores.join(", ") : "—";
      if (showPrices) {
        row.innerHTML = `<span class="stock-price">${escapeHtml(priceStr)}</span><span class="stock-product-name">${escapeHtml(productName)}</span><span class="stores-badge">${escapeHtml(storeBadge)}</span>`;
      } else {
        row.innerHTML = `<span>${escapeHtml(productName || product)}</span><span class="stores-badge">${escapeHtml(storeBadge)}</span>`;
      }
      resultsEl.appendChild(row);
    });
  }
}

onAuthStateChanged(auth, async (user) => {
  const userLineEl = document.getElementById("userLine");

  if (!user) {
    // 未登录：统一到 index 登录，跳转过去
    window.location.replace("index.html");
    return;
  }

  // 已登录：显示 Sign out，隐藏右上角 Sign in 链接
  if (appCard) {
    appCard.classList.remove("hidden");
    appCard.style.display = "";
  }
  if (brandText) brandText.classList.add("hidden");
  if (topSignOutBtn) topSignOutBtn.classList.remove("hidden");
  const navSignIn = document.getElementById("navSignIn");
  if (navSignIn) navSignIn.classList.add("hidden");
  setText(userLineEl, `Signed in as ${user.email}`);
  if (saveBtn) saveBtn.disabled = false;
  setText(appMsg, "");
  try {
    await ensureUserDoc(user.uid);
    await loadItems(user.uid);
  } catch (e) {
    console.warn("Load items:", e);
  }
});

// ---- Store search：支持 budget，使用 storeStockData 显示价格 ----
(function initStoreSearch() {
  const storeSearchInput = document.getElementById("storeSearchInput");
  const storeBudgetInput = document.getElementById("storeBudgetInput");
  const storeSearchResults = document.getElementById("storeSearchResults");
  let pricedData = { entropyCurrent: entropyStockProducts, scottysCurrent: scottysStockProducts };

  function buildResult(query, budget) {
    const q = (query || "").trim().toLowerCase();
    const budgetVal = (budget != null && budget !== "") ? parseFloat(budget) : null;
    const hasBudget = budgetVal != null && !isNaN(budgetVal) && budgetVal >= 0;
    if (!q && !hasBudget) return { status: null, message: "", matches: [] };
    const allProducts = [];
    const addProduct = (p, storeName) => {
      if (!p) return;
      const price = parsePrice(p);
      if (hasBudget && (price == null || price > budgetVal)) return;
      if (q && !p.toLowerCase().includes(q)) return;
      allProducts.push({ product: p, stores: [storeName] });
    };
    (pricedData.entropyCurrent || []).forEach(p => addProduct(p, "ENTROPY+"));
    (pricedData.scottysCurrent || []).forEach(p => addProduct(p, "Scotty's Market"));
    const status = allProducts.length > 0 ? "in_stock" : "not_sold";
    const message = allProducts.length > 0
      ? "Available at: " + [...new Set(allProducts.flatMap(m => m.stores))].join(", ")
      : "No matching products within budget.";
    return { status, message, matches: allProducts };
  }

  function doSearch() {
    if (!storeSearchResults) return;
    const query = storeSearchInput ? storeSearchInput.value : "";
    const budget = storeBudgetInput ? storeBudgetInput.value : "";
    const result = buildResult(query, budget);
    renderSearchResults(storeSearchResults, result, true);
  }

  if (storeSearchInput && storeSearchResults) {
    storeSearchInput.addEventListener("input", doSearch);
    storeSearchInput.addEventListener("change", doSearch);
  }
  if (storeBudgetInput) {
    storeBudgetInput.addEventListener("input", doSearch);
    storeBudgetInput.addEventListener("change", doSearch);
  }
  doSearch();
})();

// ENTROPY+ open hours by day (Saturday 12–8, Sun–Thu 7–10, Friday closed)
(function setEntropyOpenHours() {
  const el = document.getElementById("entropyOpenHours");
  if (!el) return;
  const schedule = [
    "7:00 AM – 10:00 PM",
    "7:00 AM – 10:00 PM",
    "7:00 AM – 10:00 PM",
    "7:00 AM – 10:00 PM",
    "7:00 AM – 10:00 PM",
    "CLOSED",
    "12:00 PM – 8:00 PM"
  ];
  const day = new Date().getDay();
  el.textContent = schedule[day];
})();

// Scotty's Market open hours by day
(function setScottyOpenHours() {
  const el = document.getElementById("scottysOpenHours");
  if (!el) return;
  const schedule = [
    "8:00 AM – 11:59 PM",
    "8:00 AM – 12:00 PM",
    "8:00 AM – 11:59 PM",
    "8:00 AM – 11:59 PM",
    "8:00 AM – 11:59 PM",
    "8:00 AM – 1:00 PM, 2:00 PM – 11:59 PM",
    "8:00 AM – 11:59 PM"
  ];
  const day = new Date().getDay();
  el.textContent = schedule[day];
})();

