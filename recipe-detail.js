/**
 * Recipe detail page: raw materials with ✓/✗ by store, steps, similar recipes, total price.
 */
import { entropyCurrent, scottysCurrent } from './storeProductsData.js';
import { entropyStockProducts, scottysStockProducts } from './storeStockData.js';

const RECIPE_STORAGE_KEY = 'recipeDetail';
const SEARCH_RESULTS_KEY = 'recipeSearchResults';
const SEARCH_QUERY_KEY = 'recipeSearchQuery';
const GEMINI_API_KEY = 'AIzaSyCDPCv35JY1SsOgAMuXzkeV9r_IPyeRsm4';

/** Get a short description of user's dietary restrictions from sessionStorage for prompts. */
function getDietaryRestrictionDescription() {
  try {
    if (sessionStorage.getItem('recipeDietaryNone') === 'true') return '';
    const allergies = (sessionStorage.getItem('recipeDietaryAllergies') || '').split(',').map(s => s.trim()).filter(Boolean);
    const intolerances = (sessionStorage.getItem('recipeDietaryIntolerances') || '').split(',').map(s => s.trim()).filter(Boolean);
    const diet = (sessionStorage.getItem('recipeDietaryDiet') || '').trim();
    const parts = [];
    if (allergies.length) parts.push('Allergies: ' + allergies.join(', '));
    if (intolerances.length) parts.push('Intolerances: ' + intolerances.join(', '));
    if (diet) parts.push('Diet: ' + diet);
    return parts.length ? parts.join('. ') : '';
  } catch (e) { return ''; }
}

function getIngredientNames(recipe) {
  if (recipe.extendedIngredients && recipe.extendedIngredients.length) {
    return recipe.extendedIngredients.map(function (ing) {
      const text = ing.original || ing.originalName || ing.name || '';
      return String(text).trim();
    }).filter(Boolean);
  }
  const names = [];
  for (let i = 1; i <= 20; i++) {
    const ing = recipe['strIngredient' + i];
    if (ing && String(ing).trim()) names.push(String(ing).trim());
  }
  return names;
}

function parsePriceFromProduct(productStr) {
  if (!productStr) return null;
  const m = String(productStr).match(/\(\$?([\d.]+)\)/);
  return m ? parseFloat(m[1]) : null;
}

function findMatchedProduct(ingredientName, productList) {
  const ing = (ingredientName || '').toLowerCase().trim();
  if (!ing || !productList || !productList.length) return null;
  const words = ing.split(/\s+/).filter(w => w.length > 1);
  const keyTerms = words.length > 1 ? [words[words.length - 1], words.join(' ')] : [ing];
  const listLower = productList.map(p => (p || '').toLowerCase());
  for (const term of keyTerms) {
    if (!term || term.length < 2) continue;
    for (const p of listLower) {
      const key = p.split('–')[0].trim();
      if (key.indexOf(term) !== -1 || term.indexOf(key) !== -1) return p;
      if (p.indexOf(term) !== -1) return p;
    }
  }
  return null;
}

function getIngredientBestPrice(ingredientName, entropyList, scottysList) {
  const e = findMatchedProduct(ingredientName, entropyList);
  const s = findMatchedProduct(ingredientName, scottysList);
  const ep = e ? parsePriceFromProduct(e) : null;
  const sp = s ? parsePriceFromProduct(s) : null;
  if (ep != null && sp != null) return Math.min(ep, sp);
  return ep != null ? ep : sp;
}

function calculateRecipeTotalPrice(recipe, entropyList, scottysList) {
  const names = getIngredientNames(recipe);
  let total = 0;
  for (const name of names) {
    const price = getIngredientBestPrice(name, entropyList, scottysList);
    if (price == null) return null;
    total += price;
  }
  return total;
}

function checkIngredientInStores(ingredientName, entropyList, scottysList) {
  const ing = (ingredientName || '').toLowerCase().trim();
  if (!ing) return { atEntropy: false, atScotty: false };
  const words = ing.split(/\s+/).filter(w => w.length > 1);
  const keyTerms = words.length > 1 ? [words[words.length - 1], words.join(' ')] : [ing];
  function listHas(list) {
    const listLower = list.map(p => (p || '').toLowerCase());
    for (const term of keyTerms) {
      if (!term || term.length < 2) continue;
      for (const p of listLower) {
        const key = p.split('–')[0].trim();
        if (key.indexOf(term) !== -1 || term.indexOf(key) !== -1) return true;
        if (p.indexOf(term) !== -1) return true;
      }
    }
    return false;
  }
  return {
    atEntropy: listHas(entropyList),
    atScotty: listHas(scottysList),
    available: listHas(entropyList) || listHas(scottysList)
  };
}

function getSteps(recipe) {
  if (recipe.analyzedInstructions && recipe.analyzedInstructions.length) {
    const steps = [];
    recipe.analyzedInstructions.forEach(inst => {
      (inst.steps || []).forEach(s => {
        if (s.step) steps.push(s.step);
      });
    });
    if (steps.length) return steps;
  }
  const raw = recipe.instructionsText || (recipe.instructions || '');
  if (!raw) return [];
  const text = String(raw).replace(/\r\n/g, '\n').trim();
  const byNumber = text.split(/\n\s*\d+[\.\)]\s*/).map(s => s.trim()).filter(Boolean);
  if (byNumber.length > 1) return byNumber;
  return text.split(/\n+/).map(s => s.trim()).filter(Boolean);
}

function recipeAllIngredientsInStore(recipe, entropyList, scottysList) {
  const names = getIngredientNames(recipe);
  for (const name of names) {
    const r = checkIngredientInStores(name, entropyList, scottysList);
    if (!r.available) return false;
  }
  return true;
}

/** Treat as similar if titles differ by at most 1–2 words (word set difference). */
function titleSimilarWithinWords(titleA, titleB, maxWordDiff = 2) {
  const words = (s) => new Set(String(s || '').toLowerCase().split(/\s+/).filter(w => w.length > 0));
  const a = words(titleA);
  const b = words(titleB);
  let diff = 0;
  for (const w of a) if (!b.has(w)) diff++;
  for (const w of b) if (!a.has(w)) diff++;
  return diff <= maxWordDiff;
}

const MEALDB_SEARCH_URL = 'https://www.themealdb.com/api/json/v1/1/search.php';
function normalizeTheMealDBMeal(m) {
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const ing = m['strIngredient' + i];
    if (ing && String(ing).trim()) ingredients.push({ name: String(ing) });
  }
  const instructions = (m.strInstructions || '').replace(/\r\n/g, ' ').trim();
  const estMinutes = instructions.length < 500 ? 30 : instructions.length < 1200 ? 45 : 60;
  return {
    id: 'tmb-' + (m.idMeal || ''),
    title: m.strMeal || 'Recipe',
    image: m.strMealThumb || '',
    sourceUrl: m.strSource || m.strYoutube || '#',
    spoonacularSourceUrl: m.strSource || m.strYoutube || '#',
    summary: instructions.slice(0, 180),
    readyInMinutes: estMinutes,
    extendedIngredients: ingredients,
    analyzedInstructions: [],
    instructionsText: m.strInstructions || ''
  };
}

function fetchTheMealDBRecipes(query) {
  if (!query || !query.trim()) return Promise.resolve([]);
  return fetch(MEALDB_SEARCH_URL + '?s=' + encodeURIComponent(query.trim()))
    .then(res => res.ok ? res.json() : { meals: null })
    .then(data => {
      const meals = Array.isArray(data.meals) ? data.meals : [];
      return meals.slice(0, 40).map(normalizeTheMealDBMeal);
    })
    .catch(() => []);
}

function showSimilarSection(similar, searchResults, entropyStock, scottysStock) {
  const similarSection = document.getElementById('recipeSimilarSection');
  const noSimilarMsg = document.getElementById('recipeNoSimilarMsg');
  const similarList = document.getElementById('recipeSimilarList');
  if (!similar || !similar.length) {
    similarSection.style.display = 'none';
    noSimilarMsg.style.display = 'block';
    return;
  }
  similarSection.style.display = 'block';
  noSimilarMsg.style.display = 'none';
  window.__similarRecipes = similar;
  const eList = Array.isArray(entropyStock) ? entropyStock : [];
  const sList = Array.isArray(scottysStock) ? scottysStock : [];
  similarList.innerHTML = similar.slice(0, 8).map((r, i) => {
    const title = escapeHtml(r.title || 'Recipe');
    const total = calculateRecipeTotalPrice(r, eList, sList);
    const priceText = total != null ? ` — $${total.toFixed(2)}` : '';
    return `<div class="recipe-detail-similar-item" data-similar-index="${i}">${title}${priceText}</div>`;
  }).join('');
  similarList.querySelectorAll('.recipe-detail-similar-item').forEach(el => {
    el.addEventListener('click', () => {
      const idx = parseInt(el.getAttribute('data-similar-index'), 10);
      const list = window.__similarRecipes;
      if (!isNaN(idx) && list && list[idx]) {
        sessionStorage.setItem(RECIPE_STORAGE_KEY, JSON.stringify(list[idx]));
        window.location.reload();
      }
    });
  });
}

function render() {
  let recipe, searchResults = [], searchQuery = '';
  try {
    const stored = sessionStorage.getItem(RECIPE_STORAGE_KEY);
    recipe = stored ? JSON.parse(stored) : null;
    const resultsStr = sessionStorage.getItem(SEARCH_RESULTS_KEY);
    if (resultsStr) searchResults = JSON.parse(resultsStr);
    searchQuery = sessionStorage.getItem(SEARCH_QUERY_KEY) || '';
  } catch (e) {
    recipe = null;
  }
  window.__searchResultsForDetail = searchResults;
  window.__searchQueryForDetail = searchQuery;

  if (!recipe) {
    document.getElementById('recipeDetailTitle').textContent = 'Recipe not found';
    document.getElementById('recipeIngredientList').innerHTML = '<li class="muted">Go back to Recipes and click a recipe.</li>';
    return;
  }

  document.getElementById('recipeDetailTitle').textContent = recipe.title || 'Recipe';
  const allIngredients = getIngredientNames(recipe);
  const entropyList = Array.isArray(entropyCurrent) ? entropyCurrent : [];
  const scottysList = Array.isArray(scottysCurrent) ? scottysCurrent : [];
  const listEl = document.getElementById('recipeIngredientList');
  const dietaryDesc = getDietaryRestrictionDescription();

  function renderIngredientList(ingredients) {
    let hasUnavailable = false;
    listEl.innerHTML = ingredients.map(ing => {
      const r = checkIngredientInStores(ing, entropyList, scottysList);
      if (!r.available) hasUnavailable = true;
      const icon = r.available ? '✓' : '✗';
      const where = [];
      if (r.atEntropy) where.push('ENTROPY+');
      if (r.atScotty) where.push("Scotty's Market");
      const whereText = where.length ? ' (' + where.join(', ') + ')' : '';
      const cls = r.available ? 'recipe-detail-ingredient-ok' : 'recipe-detail-ingredient-miss';
      return `<li class="recipe-detail-ingredient-item ${cls}"><span class="recipe-detail-ingredient-icon">${icon}</span> ${escapeHtml(ing)}${whereText}</li>`;
    }).join('');
    return hasUnavailable;
  }

  if (dietaryDesc && allIngredients.length) {
    listEl.innerHTML = '<li class="muted">Filtering ingredients by your dietary restrictions…</li>';
    filterIngredientsByDietaryWithGemini(allIngredients, dietaryDesc).then(filtered => {
      const hasUnavailable = renderIngredientList(filtered);
      continueRender(recipe, filtered, hasUnavailable, entropyList, scottysList);
    });
    return;
  }
  let hasUnavailable = renderIngredientList(allIngredients);
  continueRender(recipe, allIngredients, hasUnavailable, entropyList, scottysList);
}

function continueRender(recipe, ingredients, hasUnavailable, entropyList, scottysList) {
  const searchResults = window.__searchResultsForDetail || [];
  const searchQuery = window.__searchQueryForDetail || '';

  const steps = getSteps(recipe);
  const stepEl = document.getElementById('recipeStepList');
  stepEl.innerHTML = steps.map((s, i) => `<li class="recipe-detail-step-item">${escapeHtml(s)}</li>`).join('') || '<li class="muted">No steps available.</li>';

  const similarSection = document.getElementById('recipeSimilarSection');
  const noSimilarMsg = document.getElementById('recipeNoSimilarMsg');
  const similarList = document.getElementById('recipeSimilarList');
  const googleSimilarWrap = document.getElementById('recipeGoogleSimilar');

  function showNoSimilarAndGoogle() {
    noSimilarMsg.style.display = 'none';
    similarSection.style.display = 'none';
    if (googleSimilarWrap) googleSimilarWrap.style.display = 'block';
    tryFetchGoogleSimilar(recipe, ingredients, entropyList, scottysList, entropyStock, scottysStock);
  }

  const entropyStock = Array.isArray(entropyStockProducts) ? entropyStockProducts : [];
  const scottysStock = Array.isArray(scottysStockProducts) ? scottysStockProducts : [];

  const priceEl = document.getElementById('recipeTotalPrice');
  if (priceEl) {
    if (hasUnavailable) {
      priceEl.style.display = 'none';
    } else {
      const total = calculateRecipeTotalPrice(recipe, entropyStock, scottysStock);
      if (total != null) {
        priceEl.textContent = `Total estimated price: $${total.toFixed(2)}`;
        priceEl.style.display = 'block';
        priceEl.classList.remove('muted');
      } else {
        priceEl.textContent = 'Unable to calculate total price — some ingredients could not be matched to store prices.';
        priceEl.style.display = 'block';
        priceEl.classList.add('muted');
      }
    }
  }

  if (hasUnavailable) {
    const others = searchResults.filter(r => r.id !== recipe.id && r.title !== recipe.title);
    let similar = others.filter(r =>
      titleSimilarWithinWords(recipe.title, r.title, 2) && recipeAllIngredientsInStore(r, entropyList, scottysList)
    );
    if (!similar.length) {
      similar = others.filter(r => recipeAllIngredientsInStore(r, entropyList, scottysList));
    }
    if (similar.length) {
      showSimilarSection(similar, searchResults, entropyStock, scottysStock);
      if (googleSimilarWrap) googleSimilarWrap.style.display = 'none';
    } else if (searchQuery && searchQuery.trim()) {
      noSimilarMsg.style.display = 'block';
      noSimilarMsg.textContent = 'Looking for more similar recipes…';
      similarSection.style.display = 'none';
      fetchTheMealDBRecipes(searchQuery).then(extra => {
        const fromApi = extra.filter(r => r.id !== recipe.id && recipeAllIngredientsInStore(r, entropyList, scottysList));
        if (fromApi.length) {
          showSimilarSection(fromApi, searchResults, entropyStock, scottysStock);
          if (googleSimilarWrap) googleSimilarWrap.style.display = 'none';
        } else {
          showNoSimilarAndGoogle();
        }
      }).catch(() => { showNoSimilarAndGoogle(); });
    } else {
      showNoSimilarAndGoogle();
    }
  } else {
    similarSection.style.display = 'none';
    noSimilarMsg.style.display = 'none';
    if (googleSimilarWrap) googleSimilarWrap.style.display = 'none';
  }
}

/** Filter recipe ingredients to only those allowed by user's dietary (e.g. vegetarian: no beef). Returns Promise<string[]>; on error returns original list. */
function filterIngredientsByDietaryWithGemini(ingredients, restrictionDesc) {
  if (!GEMINI_API_KEY || !restrictionDesc || !ingredients.length) return Promise.resolve(ingredients);
  const prompt = `The user has these dietary restrictions: ${restrictionDesc}.\n\nRecipe ingredients (one per line):\n${ingredients.map((ing, i) => `${i + 1}. ${ing}`).join('\n')}\n\nList ONLY the ingredients that are ALLOWED for this user (e.g. for vegetarian: no meat, fish, beef, chicken; for vegan: no animal products). Reply with a JSON array of the allowed ingredient strings, in the same order as above. Example: ["flour","olive oil","tomatoes"]. No other text.`;
  return fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + GEMINI_API_KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 1024 }
    })
  })
    .then(res => res.json())
    .then(data => {
      const raw = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0];
      const text = (raw && raw.text ? raw.text : '').trim();
      if (!text) return ingredients;
      const first = text.indexOf('[');
      const last = text.lastIndexOf(']');
      const jsonStr = (first >= 0 && last > first) ? text.slice(first, last + 1) : text;
      try {
        const allowed = JSON.parse(jsonStr);
        if (Array.isArray(allowed) && allowed.length) return allowed;
      } catch (e) {}
      return ingredients;
    })
    .catch(() => ingredients);
}

function tryFetchGoogleSimilar(recipe, ingredients, entropyList, scottysList, entropyStock, scottysStock) {
  const wrap = document.getElementById('recipeGoogleSimilar');
  const loadingEl = document.getElementById('recipeGoogleSimilarLoading');
  const contentEl = document.getElementById('recipeGoogleSimilarContent');
  const titleEl = document.getElementById('recipeGoogleSimilarTitle');
  const ingListEl = document.getElementById('recipeGoogleIngredientList');
  const stepListEl = document.getElementById('recipeGoogleStepList');
  if (!wrap) return;
  wrap.style.display = 'block';
  if (loadingEl) loadingEl.style.display = 'block';
  if (contentEl) contentEl.style.display = 'none';

  if (!GEMINI_API_KEY) {
    if (loadingEl) {
      loadingEl.textContent = 'Add GEMINI_API_KEY in recipe-detail.js to get a similar recipe from Google (Gemini).';
      loadingEl.classList.remove('recipe-detail-google-loading');
    }
    return;
  }

  const missing = ingredients.filter(ing => !checkIngredientInStores(ing, entropyList, scottysList).available);
  const availableProducts = [...new Set([...(entropyList || []), ...(scottysList || [])])].slice(0, 120).join(', ');
  const dietaryDesc = getDietaryRestrictionDescription();
  const dietaryLine = dietaryDesc
    ? `\n- The user's dietary restrictions: ${dietaryDesc}. The recipe MUST comply (e.g. vegetarian: no meat/fish; vegan: no animal products; allergies: exclude those ingredients).\n`
    : '\n';
  const prompt = `You are a recipe assistant. The user wanted to make: "${recipe.title}". They cannot get these ingredients at their store: ${missing.join(', ')}. Their store sells things like: ${availableProducts}.

Suggest ONE similar recipe that:
- Uses ONLY ingredients that could come from a campus convenience store like the list above (no exotic items).
- Is a real, simple recipe (e.g. pasta, sandwich, salad, stir-fry, eggs, oatmeal).${dietaryLine}

Reply in this EXACT format (use these section headers and dashes for list items):

TITLE: [recipe name]

INGREDIENTS:
- [ingredient 1 with amount if needed]
- [ingredient 2]
- [etc.]

STEPS:
1. [first step]
2. [second step]
3. [etc.]`;

  fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 1024 }
    })
  })
    .then(res => res.json())
    .then(data => {
      if (loadingEl) loadingEl.style.display = 'none';
      if (data.error) {
        const msg = data.error.message || JSON.stringify(data.error);
        loadingEl.textContent = 'Gemini error: ' + msg;
        loadingEl.style.display = 'block';
        return;
      }
      const raw = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0];
      const text = raw && raw.text ? raw.text.trim() : '';
      if (!text) {
        loadingEl.textContent = 'Could not get a similar recipe from Google.';
        loadingEl.style.display = 'block';
        return;
      }
      const parsed = parseGoogleRecipeText(text);
      if (parsed.title) titleEl.textContent = parsed.title;
      if (parsed.ingredients.length) {
        ingListEl.innerHTML = parsed.ingredients.map(ing => `<li class="recipe-detail-ingredient-item recipe-detail-ingredient-ok"><span class="recipe-detail-ingredient-icon">✓</span> ${escapeHtml(ing)}</li>`).join('');
      } else ingListEl.innerHTML = '<li class="muted">No ingredients listed.</li>';
      if (parsed.steps.length) {
        stepListEl.innerHTML = parsed.steps.map(s => `<li class="recipe-detail-step-item">${escapeHtml(s)}</li>`).join('');
      } else stepListEl.innerHTML = '<li class="muted">No steps listed.</li>';
      const priceEl = document.getElementById('recipeGoogleTotalPrice');
      if (priceEl) {
        const eList = Array.isArray(entropyStock) ? entropyStock : [];
        const sList = Array.isArray(scottysStock) ? scottysStock : [];
        const recipeForPrice = { extendedIngredients: parsed.ingredients.map(n => ({ name: n })) };
        const total = calculateRecipeTotalPrice(recipeForPrice, eList, sList);
        if (total != null) {
          priceEl.textContent = `Total estimated price: $${total.toFixed(2)}`;
          priceEl.style.display = 'block';
          priceEl.classList.remove('muted');
        } else {
          priceEl.style.display = 'none';
        }
      }
      contentEl.style.display = 'block';
    })
    .catch(err => {
      if (loadingEl) {
        loadingEl.style.display = 'block';
        loadingEl.textContent = 'Request failed: ' + (err.message || 'Check network / CORS. Run from localhost or a server.');
      }
    });
}

function parseGoogleRecipeText(text) {
  const out = { title: '', ingredients: [], steps: [] };
  const titleMatch = text.match(/TITLE:\s*(.+?)(?=\n\n|\nINGREDIENTS:|$)/is);
  if (titleMatch) out.title = titleMatch[1].trim();
  const ingBlock = text.match(/INGREDIENTS:\s*([\s\S]+?)(?=\n\nSTEPS:|\nSTEPS:|$)/i);
  if (ingBlock) {
    out.ingredients = ingBlock[1].split(/\n/).map(l => l.replace(/^[\s\-*•]+\s*/, '').trim()).filter(Boolean);
  }
  const stepsBlock = text.match(/STEPS:\s*([\s\S]+?)$/i);
  if (stepsBlock) {
    out.steps = stepsBlock[1].split(/\n/).map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  }
  return out;
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

async function syncDietaryFromFirestore() {
  try {
    const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js');
    const { getAuth } = await import('https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js');
    const { getFirestore, doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js');
    const app = initializeApp({
      apiKey: 'AIzaSyD-P8bDw7mLE5X8Id3wTim-snWHF47hrPk',
      authDomain: 'tartanhacks-5c189.firebaseapp.com',
      projectId: 'tartanhacks-5c189',
      storageBucket: 'tartanhacks-5c189.firebasestorage.app',
      messagingSenderId: '122423088485',
      appId: '1:122423088485:web:d5de857b58d995dafa7d8c',
      measurementId: 'G-JT5DQ6NVXP'
    });
    const user = getAuth(app).currentUser;
    if (!user) return;
    const snap = await getDoc(doc(getFirestore(app), 'users', user.uid));
    if (!snap.exists()) return;
    const dietary = snap.data().dietary;
    if (!dietary || typeof dietary !== 'object') return;
    sessionStorage.setItem('recipeDietaryNone', dietary.none !== false ? 'true' : 'false');
    sessionStorage.setItem('recipeDietaryAllergies', (dietary.allergies && dietary.allergies.join(',')) || '');
    sessionStorage.setItem('recipeDietaryIntolerances', (dietary.intolerances && dietary.intolerances.join(',')) || '');
    sessionStorage.setItem('recipeDietaryDiet', dietary.diet || '');
  } catch (e) { console.warn('Recipe detail: sync dietary failed', e); }
}

document.addEventListener('DOMContentLoaded', async () => {
  await syncDietaryFromFirestore();
  render();
  const signOut = document.getElementById('recipeSignOutBtn');
  if (signOut) {
    signOut.addEventListener('click', async () => {
      try {
        const { getAuth, signOut: authSignOut } = await import('https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js');
        const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js');
        const app = initializeApp({
          apiKey: "AIzaSyD-P8bDw7mLE5X8Id3wTim-snWHF47hrPk",
          authDomain: "tartanhacks-5c189.firebaseapp.com",
          projectId: "tartanhacks-5c189",
          storageBucket: "tartanhacks-5c189.firebasestorage.app",
          messagingSenderId: "122423088485",
          appId: "1:122423088485:web:d5de857b58d995dafa7d8c",
          measurementId: "G-JT5DQ6NVXP"
        });
        await authSignOut(getAuth(app));
      } catch (e) { console.warn(e); }
      window.location.href = 'index.html';
    });
  }
});
