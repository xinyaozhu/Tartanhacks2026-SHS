import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import { getAuth, signOut } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";
import {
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

const topSignOutBtn = document.getElementById("topSignOutBtn");
if (topSignOutBtn) topSignOutBtn.addEventListener("click", () => signOut(auth));

const GLOBAL_STORES_REF = doc(db, "stores", "products");

async function getGlobalStoreData() {
  try {
    const snap = await getDoc(GLOBAL_STORES_REF);
    const data = snap.exists() ? snap.data() : {};
    const entropyFullList = (data.entropyFull && data.entropyFull.length) ? data.entropyFull : (data.entropy && data.entropy.length) ? data.entropy : entropyStockProducts;
    const entropyCurrentList = (data.entropyCurrent && data.entropyCurrent.length) ? data.entropyCurrent : (data.entropy && data.entropy.length) ? data.entropy : entropyStockProducts;
    const scottysFullList = (data.scottysFull && data.scottysFull.length) ? data.scottysFull : (data.scottysMarket && data.scottysMarket.length) ? data.scottysMarket : scottysStockProducts;
    const scottysCurrentList = (data.scottysCurrent && data.scottysCurrent.length) ? data.scottysCurrent : (data.scottysMarket && data.scottysMarket.length) ? data.scottysMarket : scottysStockProducts;
    return {
      entropyFull: entropyFullList,
      entropyCurrent: entropyCurrentList,
      scottysFull: scottysFullList,
      scottysCurrent: scottysCurrentList
    };
  } catch (e) {
    return {
      entropyFull: entropyStockProducts,
      entropyCurrent: entropyStockProducts,
      scottysFull: scottysStockProducts,
      scottysCurrent: scottysStockProducts
    };
  }
}

function parsePrice(productStr) {
  if (!productStr) return null;
  const m = productStr.match(/\(\$?([\d.]+)\)/);
  return m ? parseFloat(m[1]) : null;
}

function stripPriceFromName(productStr) {
  if (!productStr) return productStr;
  return productStr.replace(/\s*\(\$?[\d.]+\)\s*$/, "").trim();
}

function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

/** Same display logic as main page: status row + result rows with product and store badge */
function renderSearchResults(resultsEl, searchResult) {
  if (!resultsEl) return;
  resultsEl.innerHTML = "";
  if (!searchResult || searchResult.status == null) {
    resultsEl.textContent = "Type to filter (e.g. milk, bread).";
    return;
  }
  const statusRow = document.createElement("div");
  statusRow.className = "result-status result-status--" + searchResult.status;
  statusRow.textContent = searchResult.message;
  resultsEl.appendChild(statusRow);
  if (searchResult.matches && searchResult.matches.length > 0) {
    searchResult.matches.forEach(({ product, stores }) => {
      const row = document.createElement("div");
      row.className = "result-row stock-result-row";
      const price = parsePrice(product);
      const priceStr = price != null ? `$${price.toFixed(2)}` : "—";
      const productName = stripPriceFromName(product);
      const storeBadge = stores.length ? stores.join(", ") : "—";
      row.innerHTML = `<span class="stock-price">${escapeHtml(priceStr)}</span><span class="stock-product-name">${escapeHtml(productName)}</span><span class="stores-badge">${escapeHtml(storeBadge)}</span>`;
      resultsEl.appendChild(row);
    });
  }
}

(function initStockPage() {
  const store = (document.body && document.body.getAttribute("data-store")) || "entropy";
  const storeName = store === "scottys" ? "Scotty's Market" : "ENTROPY+";
  const listEl = document.getElementById("stockProductList");
  const filterInput = document.getElementById("stockFilterInput");
  const budgetInput = document.getElementById("stockBudgetInput");
  if (!listEl) return;

  let storeData = {
    entropyCurrent: entropyStockProducts,
    scottysCurrent: scottysStockProducts
  };

  function buildResult(currentList, query, budget) {
    const q = (query || "").trim().toLowerCase();
    const list = currentList || [];
    let filtered = q
      ? list.filter(p => p && p.toLowerCase().includes(q))
      : list;
    const budgetVal = budget != null && budget !== "" ? parseFloat(budget) : null;
    if (budgetVal != null && !isNaN(budgetVal) && budgetVal >= 0) {
      filtered = filtered.filter(p => {
        const price = parsePrice(p);
        return price == null || price <= budgetVal;
      });
    }
    const matches = filtered.map(p => ({ product: p, stores: [storeName] }));
    let status = "in_stock";
    let message;
    if (matches.length > 0) {
      message = `Available at ${storeName} (${matches.length} item${matches.length !== 1 ? "s" : ""})`;
    } else if (q) {
      status = "not_sold";
      message = "No matching products. Try a different filter.";
    } else {
      message = `No products listed for ${storeName}.`;
    }
    return { status, message, matches };
  }

  function doFilter() {
    const currentList = store === "entropy" ? storeData.entropyCurrent : storeData.scottysCurrent;
    const query = filterInput ? filterInput.value : "";
    const budget = budgetInput ? budgetInput.value : "";
    const result = buildResult(currentList, query, budget);
    renderSearchResults(listEl, result);
  }

  if (filterInput) {
    filterInput.addEventListener("input", doFilter);
    filterInput.addEventListener("change", doFilter);
  }
  if (budgetInput) {
    budgetInput.addEventListener("input", doFilter);
    budgetInput.addEventListener("change", doFilter);
  }

  getGlobalStoreData().then(function (data) {
    if (data) {
      storeData = data;
    }
    doFilter();
  }).catch(function () {
    doFilter();
  });
})();
