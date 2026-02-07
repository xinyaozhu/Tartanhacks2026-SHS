/**
 * Scotty Challenge: Draw Scotty in one stroke. Higher completion = better rank.
 */
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  query,
  limit,
  onSnapshot,
  getDocs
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

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const CANVAS_SIZE = 256;
const SCOTTY_SIZE = 32;
const STROKE_RADIUS = 3;
const ALPHA_THRESHOLD = 50;

let scottyMaskPixels = [];
let scottyMaskTotal = 0;
let isDrawing = false;
let strokePoints = [];
let submitted = false;

const canvas = document.getElementById("scottyGameCanvas");
const refImg = document.getElementById("scottyGameRef");
const resetBtn = document.getElementById("scottyGameResetBtn");
const resultEl = document.getElementById("scottyGameResult");
const leaderboardList = document.getElementById("scottyLeaderboardList");

const ctx = canvas && canvas.getContext("2d", { alpha: true });

function loadScottyMask() {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const off = document.createElement("canvas");
      off.width = CANVAS_SIZE;
      off.height = CANVAS_SIZE;
      const octx = off.getContext("2d");
      const sw = img.naturalWidth || SCOTTY_SIZE;
      const sh = img.naturalHeight || SCOTTY_SIZE;
      octx.drawImage(img, 0, 0, sw, sh, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
      const data = octx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      scottyMaskPixels = [];
      for (let i = 0; i < data.data.length; i += 4) {
        if (data.data[i + 3] >= ALPHA_THRESHOLD) {
          scottyMaskPixels.push({ x: (i / 4) % CANVAS_SIZE, y: Math.floor((i / 4) / CANVAS_SIZE) });
        }
      }
      scottyMaskTotal = scottyMaskPixels.length;
      resolve();
    };
    img.onerror = reject;
    img.src = refImg.src;
  });
}

function drawBackground() {
  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
}

function drawStroke() {
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (strokePoints.length === 1) {
    ctx.beginPath();
    ctx.arc(strokePoints[0].x, strokePoints[0].y, 2, 0, Math.PI * 2);
    ctx.fillStyle = "#000000";
    ctx.fill();
    return;
  }
  if (strokePoints.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(strokePoints[0].x, strokePoints[0].y);
  for (let i = 1; i < strokePoints.length; i++) {
    ctx.lineTo(strokePoints[i].x, strokePoints[i].y);
  }
  ctx.stroke();
}

function calcCompletion() {
  if (scottyMaskTotal === 0 || strokePoints.length === 0) return 0;
  const hit = new Set();
  const r = STROKE_RADIUS;
  const r2 = r * r;
  for (const p of strokePoints) {
    for (const m of scottyMaskPixels) {
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      if (dx * dx + dy * dy <= r2) {
        hit.add(m.x + "," + m.y);
      }
    }
  }
  return Math.round((hit.size / scottyMaskTotal) * 100);
}

function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;
  return { x, y };
}

function handlePointerDown(e) {
  if (submitted) return;
  e.preventDefault();
  isDrawing = true;
  strokePoints = [getPointerPos(e)];
  drawBackground();
  drawStroke();
}

function handlePointerMove(e) {
  if (!isDrawing || submitted) return;
  e.preventDefault();
  strokePoints.push(getPointerPos(e));
  drawBackground();
  drawStroke();
}

async function handlePointerUp(e) {
  if (!isDrawing || submitted) return;
  e.preventDefault();
  isDrawing = false;
  submitted = true;

  const pct = calcCompletion();
  if (resultEl) resultEl.textContent = `Completion: ${pct}%`;

  const user = auth.currentUser;
  if (!user) {
    if (resultEl) resultEl.textContent += " Sign in to save your score.";
    return;
  }
  if (pct > 0) {
    try {
      const email = user.email || (user.providerData && user.providerData[0]?.email) || "Anonymous";
      await addDoc(collection(db, "scottyGameScores"), {
        userId: user.uid,
        userEmail: email,
        percentage: pct,
        timestamp: Date.now()
      });
    } catch (err) {
      console.warn("Save score failed:", err);
      if (resultEl) resultEl.textContent += " Failed to save: " + (err.message || String(err));
    }
  }
}

function resetGame() {
  submitted = false;
  strokePoints = [];
  drawBackground();
  if (resultEl) resultEl.textContent = "";
}

function attachDrawingListeners() {
  if (!canvas) return;
  canvas.addEventListener("mousedown", handlePointerDown, { passive: false });
  canvas.addEventListener("touchstart", (e) => { e.preventDefault(); handlePointerDown(e.touches[0]); }, { passive: false });
  window.addEventListener("mousemove", handlePointerMove, { passive: false });
  window.addEventListener("mouseup", handlePointerUp, { passive: false });
  window.addEventListener("touchmove", (e) => { if (isDrawing) { e.preventDefault(); handlePointerMove(e.touches[0]); } }, { passive: false });
  window.addEventListener("touchend", (e) => { if (e.changedTouches[0]) handlePointerUp(e.changedTouches[0]); }, { passive: false });
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", attachDrawingListeners);
} else {
  attachDrawingListeners();
}

if (resetBtn) resetBtn.addEventListener("click", resetGame);

function renderLeaderboard(snap) {
  if (!leaderboardList) return;
  try {
    const byUser = new Map();
    (snap?.docs || []).forEach((docSnap) => {
      const d = docSnap.data();
      const uid = d.userId;
      const pct = d.percentage || 0;
      if (!byUser.has(uid) || byUser.get(uid).percentage < pct) {
        byUser.set(uid, { userEmail: d.userEmail || "Anonymous", percentage: pct });
      }
    });
    const sorted = [...byUser.entries()].sort((a, b) => b[1].percentage - a[1].percentage).slice(0, 10);
    leaderboardList.innerHTML = "";
    sorted.forEach((entry, i) => {
      const d = entry[1];
      const li = document.createElement("li");
      li.className = "scotty-leaderboard-item";
      const email = (d.userEmail && d.userEmail !== "Anonymous") ? maskEmailMiddle(d.userEmail) : "—";
      li.innerHTML = `<span class="scotty-rank">#${i + 1}</span> <span class="scotty-email">${email}</span> <span class="scotty-pct">${d.percentage}%</span>`;
      leaderboardList.appendChild(li);
    });
    if (sorted.length === 0) {
      leaderboardList.innerHTML = "<li class=\"scotty-leaderboard-empty muted\">No records yet. Be the first!</li>";
    }
  } catch (err) {
    console.warn("Leaderboard render failed:", err);
    leaderboardList.innerHTML = "<li class=\"scotty-leaderboard-empty muted\">Failed to load leaderboard</li>";
  }
}

function setupLeaderboardListener() {
  if (!leaderboardList) return;
  const coll = collection(db, "scottyGameScores");
  const q = query(coll, limit(200));

  function onError(err) {
    console.warn("Leaderboard listener failed:", err);
    getDocs(q).then((snap) => renderLeaderboard(snap)).catch((fallbackErr) => {
      console.warn("Leaderboard fallback getDocs failed:", fallbackErr);
      leaderboardList.innerHTML = "<li class=\"scotty-leaderboard-empty muted\">Failed to load leaderboard</li>";
    });
  }

  onSnapshot(q, (snap) => renderLeaderboard(snap), onError);
}

function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

function maskEmailMiddle(email) {
  if (!email || email === "Anonymous") return "—";
  const at = email.indexOf("@");
  if (at <= 0) return escapeHtml(email);
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 1) return escapeHtml(local + "****" + domain);
  return escapeHtml(local[0] + "****" + local[local.length - 1] + domain);
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    if (window.location.href.includes("scotty-game")) window.location.replace("index.html");
    return;
  }
  const hasEmail = user.isAnonymous === false && (user.email || (user.providerData && user.providerData[0]?.email));
  if (!hasEmail) {
    window.location.replace("index.html");
    return;
  }
  setupLeaderboardListener();
});

function init() {
  if (!canvas || !refImg) return;
  refImg.addEventListener("load", () => {
    loadScottyMask().then(() => {
      drawBackground();
    }).catch((e) => console.warn("Load Scotty mask failed:", e));
  });
  if (refImg.complete) refImg.dispatchEvent(new Event("load"));
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
