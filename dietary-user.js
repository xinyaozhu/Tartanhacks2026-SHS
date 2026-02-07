/**
 * Load and save dietary restrictions per user in Firestore.
 * Used on recipes-dietary.html: on load fetches user's dietary and applies to form;
 * on Done click saves to Firestore (and sessionStorage is already updated by inline script) then navigates.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyD-P8bDw7mLE5X8Id3wTim-snWHF47hrPk',
  authDomain: 'tartanhacks-5c189.firebaseapp.com',
  projectId: 'tartanhacks-5c189',
  storageBucket: 'tartanhacks-5c189.firebasestorage.app',
  messagingSenderId: '122423088485',
  appId: '1:122423088485:web:d5de857b58d995dafa7d8c',
  measurementId: 'G-JT5DQ6NVXP'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

function getDietaryFromForm() {
  const allergies = [];
  document.querySelectorAll('input[name="allergy"]:checked').forEach(cb => { if (cb.value) allergies.push(cb.value); });
  const intolerances = [];
  document.querySelectorAll('input[name="intolerance"]:checked').forEach(cb => { if (cb.value) intolerances.push(cb.value); });
  const dietEl = document.querySelector('input[name="diet"]:checked');
  const diet = dietEl ? dietEl.value : '';
  const hasRestrictions = allergies.length > 0 || intolerances.length > 0 || !!diet;
  return {
    none: !hasRestrictions,
    allergies,
    intolerances,
    diet
  };
}

function applyDietaryToForm(data) {
  if (!data || typeof data !== 'object') return;
  const noneCb = document.getElementById('recipeDietaryNone');
  if (noneCb) noneCb.checked = data.none !== false;
  const allergyVals = Array.isArray(data.allergies) ? data.allergies : [];
  document.querySelectorAll('input[name="allergy"]').forEach(cb => {
    cb.checked = allergyVals.indexOf(cb.value) !== -1;
  });
  const intoleranceVals = Array.isArray(data.intolerances) ? data.intolerances : [];
  document.querySelectorAll('input[name="intolerance"]').forEach(cb => {
    cb.checked = intoleranceVals.indexOf(cb.value) !== -1;
  });
  const dietVal = data.diet || '';
  document.querySelectorAll('input[name="diet"]').forEach(cb => {
    cb.checked = (cb.value === dietVal);
  });
  if (allergyVals.length || intoleranceVals.length || dietVal) {
    if (noneCb) noneCb.checked = false;
  }
  // Sync to sessionStorage so recipes.js uses same state
  try {
    sessionStorage.setItem('recipeDietaryNone', data.none !== false ? 'true' : 'false');
    sessionStorage.setItem('recipeDietaryAllergies', allergyVals.join(','));
    sessionStorage.setItem('recipeDietaryIntolerances', intoleranceVals.join(','));
    sessionStorage.setItem('recipeDietaryDiet', dietVal);
  } catch (e) {}
}

async function loadUserDietary() {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    const data = snap.exists() ? snap.data() : null;
    const dietary = data && data.dietary;
    if (dietary) {
      applyDietaryToForm(dietary);
    }
  } catch (e) {
    console.warn('Load dietary from Firestore failed:', e);
  }
}

async function saveUserDietary() {
  let user = auth.currentUser;
  const dietary = getDietaryFromForm();
  try {
    sessionStorage.setItem('recipeDietaryNone', dietary.none ? 'true' : 'false');
    sessionStorage.setItem('recipeDietaryAllergies', dietary.allergies.join(','));
    sessionStorage.setItem('recipeDietaryIntolerances', dietary.intolerances.join(','));
    sessionStorage.setItem('recipeDietaryDiet', dietary.diet || '');
  } catch (e) {}
  if (!user) {
    try {
      const cred = await signInAnonymously(auth);
      user = cred.user;
    } catch (e) {
      const msg = 'Anonymous sign-in failed. In Firebase Console enable: Authentication → Sign-in method → Anonymous.';
      console.warn(msg, e);
      throw new Error(msg + ' ' + (e && e.message ? e.message : ''));
    }
  }
  if (user) {
    try {
      await setDoc(doc(db, 'users', user.uid), { dietary }, { merge: true });
    } catch (e) {
      const msg = 'Firestore save failed. Deploy firestore.rules (see ADMIN_SETUP.md).';
      console.warn(msg, e);
      throw new Error(msg + ' ' + (e && e.message ? e.message : ''));
    }
  }
  window.location.href = 'recipes.html';
}

function init() {
  const run = () => {
    loadUserDietary();
    window.onRecipeDietaryDone = saveUserDietary;

    const btn = document.getElementById('recipeDoneBtn');
    const msgEl = document.getElementById('recipeDietarySaveMsg');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (msgEl) {
          msgEl.style.display = 'none';
          msgEl.textContent = '';
        }
        if (typeof saveDietaryToSessionStorage === 'function') saveDietaryToSessionStorage();
        saveUserDietary().catch((err) => {
          if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.textContent = 'Save failed: ' + (err && err.message ? err.message : 'Enable Anonymous auth + deploy Firestore rules (see ADMIN_SETUP.md).');
            msgEl.style.color = '#c23';
          }
          console.error('Dietary save error:', err);
        });
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
}

init();
