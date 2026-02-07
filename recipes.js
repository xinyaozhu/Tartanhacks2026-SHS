/**
 * Recipe search from multiple sources: Spoonacular, TheMealDB, Edamam, and links to other recipe websites.
 * If you get 401 Unauthorized: replace API_KEY below with a free key from https://spoonacular.com/food-api/console
 */
(function () {
  const API_KEY = 'b749a22fc3e040f79f4bbd23981e0e89'; // Free key: spoonacular.com/food-api/console
  const SEARCH_URL = 'https://api.spoonacular.com/recipes/complexSearch';
  const INFO_URL = 'https://api.spoonacular.com/recipes/informationBulk';
  const MEALDB_SEARCH_URL = 'https://www.themealdb.com/api/json/v1/1/search.php';
  // Edamam aggregates recipes from many websites. Get free keys: https://developer.edamam.com/edamam-recipe-api
  const EDAMAM_APP_ID = '';
  const EDAMAM_APP_KEY = '';
  const EDAMAM_SEARCH_URL = 'https://api.edamam.com/api/recipes/v2';
  const GEMINI_API_KEY = 'AIzaSyCDPCv35JY1SsOgAMuXzkeV9r_IPyeRsm4';

  const searchInput = document.getElementById('recipeSearch');
  const recipeList = document.getElementById('recipeList');
  const healthyCheckbox = document.getElementById('recipeHealthy');
  const submitBtn = document.getElementById('recipeSubmitBtn');
  const submitMainBtn = document.getElementById('recipeSubmitMainBtn');

  if (!searchInput || !recipeList) return;

  // Dietary "None": when checked, clear others; when any other is checked, uncheck None
  var dietaryNoneCheckbox = document.getElementById('recipeDietaryNone');
  if (dietaryNoneCheckbox) {
    dietaryNoneCheckbox.addEventListener('change', function () {
      if (this.checked) {
        document.querySelectorAll('input[name="allergy"], input[name="intolerance"], input[name="diet"]').forEach(function (cb) { cb.checked = false; });
      }
    });
  }
  document.querySelectorAll('input[name="allergy"], input[name="intolerance"], input[name="diet"]').forEach(function (cb) {
    cb.addEventListener('change', function () {
      if (this.checked && dietaryNoneCheckbox) dietaryNoneCheckbox.checked = false;
    });
  });

  // Difficulty: single selection
  var selectedDifficulty = null;
  document.querySelectorAll('.recipe-difficulty-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.recipe-difficulty-btn').forEach(function (b) { b.classList.remove('active'); });
      this.classList.add('active');
      selectedDifficulty = this.getAttribute('data-difficulty');
      var diffInput = document.getElementById('recipeDifficulty');
      if (diffInput) diffInput.value = selectedDifficulty || 'all';
      try { sessionStorage.setItem('recipeDifficulty', selectedDifficulty || 'all'); } catch (e) {}
    });
  });

  function getSavedDietaryNone() {
    try {
      var v = sessionStorage.getItem('recipeDietaryNone');
      if (v === 'false') return false;
      if (v === 'true') return true;
    } catch (e) {}
    return true;
  }

  function isDietaryNoneChecked() {
    var noneEl = document.getElementById('recipeDietaryNone');
    if (noneEl) return noneEl.checked;
    if (!getSavedDietaryNone()) return false;
    try {
      var a = sessionStorage.getItem('recipeDietaryAllergies') || '';
      var b = sessionStorage.getItem('recipeDietaryIntolerances') || '';
      var d = sessionStorage.getItem('recipeDietaryDiet') || '';
      if (a.trim() || b.trim() || d.trim()) return false;
    } catch (e) {}
    return true;
  }

  function getSelectedDiet() {
    if (isDietaryNoneChecked()) return null;
    var dietCheckbox = document.querySelector('input[name="diet"]:checked');
    if (dietCheckbox) {
      var v = (dietCheckbox.value || '').toLowerCase();
      if (v === 'vegan') return 'vegan';
      if (v === 'vegetarian') return 'vegetarian';
      if (v === 'keto') return 'ketogenic';
      if (v === 'paleo') return 'paleo';
      return null;
    }
    try {
      var saved = sessionStorage.getItem('recipeDietaryDiet') || '';
      saved = saved.toLowerCase();
      if (saved === 'vegan' || saved === 'vegetarian' || saved === 'ketogenic' || saved === 'paleo') return saved === 'ketogenic' ? 'ketogenic' : saved;
    } catch (e) {}
    return null;
  }

  /** All selected diet values for client-side filtering (includes halal/kosher). */
  function getSelectedDietsForFilter() {
    if (isDietaryNoneChecked()) return [];
    var list = [];
    document.querySelectorAll('input[name="diet"]:checked').forEach(function (cb) {
      var v = (cb.value || '').toLowerCase();
      if (v) list.push(v);
    });
    if (list.length) return list;
    try {
      var saved = sessionStorage.getItem('recipeDietaryDiet') || '';
      if (saved) list.push(saved.toLowerCase());
    } catch (e) {}
    return list;
  }

  /**
   * Compute recipe difficulty from cooking time only.
   * Easy: under 30 min | Medium: 30–39 min | Hard: 40+ min.
   */
  function computeDifficulty(recipe) {
    var minutes = Number(recipe.readyInMinutes);
    if (minutes <= 0 || !isFinite(minutes)) minutes = 35;
    if (minutes < 30) return 'easy';
    if (minutes < 40) return 'medium';
    return 'hard';
  }

  function getSelectedIntolerances() {
    if (isDietaryNoneChecked()) return [];
    var list = [];
    document.querySelectorAll('input[name="allergy"]:checked').forEach(function (cb) {
      var v = (cb.value || '').toLowerCase();
      if (v === 'tree-nut') v = 'tree nut';
      list.push(v);
    });
    document.querySelectorAll('input[name="intolerance"]:checked').forEach(function (cb) {
      var v = (cb.value || '').toLowerCase();
      if (v === 'lactose' && list.indexOf('dairy') === -1) list.push('dairy');
      if (v === 'gluten' && list.indexOf('gluten') === -1) list.push('gluten');
    });
    if (list.length) return list.filter(Boolean);
    try {
      var a = sessionStorage.getItem('recipeDietaryAllergies') || '';
      var b = sessionStorage.getItem('recipeDietaryIntolerances') || '';
      a.split(',').forEach(function (v) { v = v.trim().toLowerCase(); if (v) { if (v === 'tree-nut') v = 'tree nut'; list.push(v); } });
      b.split(',').forEach(function (v) { v = v.trim().toLowerCase(); if (v === 'lactose' && list.indexOf('dairy') === -1) list.push('dairy'); if (v === 'gluten' && list.indexOf('gluten') === -1) list.push('gluten'); });
    } catch (e) {}
    return list.filter(Boolean);
  }

  /** Get list of ingredient names (lowercase) from any recipe format (Spoonacular or TheMealDB). */
  function getIngredientNames(recipe) {
    if (recipe.extendedIngredients && recipe.extendedIngredients.length) {
      return recipe.extendedIngredients.map(function (ing) {
        var text = ing.original || ing.originalName || ing.name || '';
        return String(text).toLowerCase().trim();
      }).filter(Boolean);
    }
    var names = [];
    for (var i = 1; i <= 20; i++) {
      var ing = recipe['strIngredient' + i];
      if (ing && String(ing).trim()) names.push(String(ing).toLowerCase());
    }
    return names;
  }

  /** Ingredient keywords per allergy/intolerance: if ANY keyword appears in recipe ingredients, the recipe is EXCLUDED (e.g. user checks Dairy → no milk, butter, cheese, etc.). Include Chinese. */
  var ALLERGY_INGREDIENT_KEYWORDS = {
    dairy: ['milk', 'cream', 'cheese', 'butter', 'yogurt', 'yoghurt', 'whey', 'dairy', 'cream cheese', 'sour cream', 'cottage cheese', 'ricotta', 'mozzarella', 'parmesan', 'half-and-half', 'condensed milk', 'evaporated milk', 'buttermilk', 'custard', 'ice cream', 'gelato', '\u725b\u5976', '\u5976\u6cb9', '\u5976\u916a', '\u9ec4\u6cb9', '\u9178\u5976', '\u4e73\u5236\u54c1'],
    egg: ['egg', 'eggs', 'mayonnaise', 'mayo', 'egg white', 'egg yolk'],
    peanut: ['peanut', 'peanuts', 'peanut butter'],
    'tree nut': ['almond', 'walnut', 'pecan', 'cashew', 'hazelnut', 'macadamia', 'pistachio', 'pine nut', 'brazil nut', 'marzipan', 'nut butter'],
    shellfish: ['shrimp', 'crab', 'lobster', 'clam', 'oyster', 'scallop', 'mussel', 'shellfish', 'prawn', 'prawns', 'crawfish', 'squid', 'octopus', 'scampi'],
    soy: ['soy', 'soybean', 'tofu', 'edamame', 'miso', 'tempeh', 'soy sauce', 'soya'],
    wheat: ['wheat', 'flour', 'bread', 'pasta', 'noodle', 'couscous', 'breadcrumb', 'semolina', 'whole wheat'],
    gluten: ['wheat', 'flour', 'bread', 'barley', 'rye', 'oat', 'pasta', 'noodle', 'breadcrumb', 'semolina', 'seitan']
  };

  /** Forbidden ingredient keywords per diet (any match = exclude). */
  var DIET_FORBIDDEN = {
    vegan: ['meat', 'beef', 'pork', 'chicken', 'fish', 'tuna', 'salmon', 'shrimp', 'bacon', 'ham', 'lamb', 'turkey', 'milk', 'cream', 'cheese', 'butter', 'yogurt', 'egg', 'eggs', 'honey', 'gelatin'],
    vegetarian: ['meat', 'beef', 'pork', 'chicken', 'fish', 'tuna', 'salmon', 'shrimp', 'bacon', 'ham', 'lamb', 'turkey', 'anchovy'],
    ketogenic: [],
    paleo: [],
    halal: ['pork', 'bacon', 'ham', 'gelatin', 'lard', 'wine', 'beer', 'alcohol', 'rum', 'vodka', 'brandy', 'liqueur', 'sherry', 'cognac', 'whiskey', 'bourbon'],
    kosher: ['pork', 'bacon', 'ham', 'gelatin', 'lard', 'shrimp', 'crab', 'lobster', 'clam', 'oyster', 'scallop', 'mussel', 'shellfish', 'crawfish', 'squid', 'octopus']
  };

  /** Return true if recipe is safe for the given diets and intolerances (allergies). */
  function recipeMatchesDietary(recipe, diets, intolerances) {
    var ingredients = getIngredientNames(recipe);
    var titleSummary = ((recipe.title || '') + ' ' + (recipe.summary || '')).toLowerCase();
    var ingText = ingredients.join(' ');
    var fullText = (ingText + ' ' + titleSummary).trim();
    var i, j, k, term, keywords;
    if (intolerances && intolerances.length) {
      if (!fullText) return false;
      for (i = 0; i < intolerances.length; i++) {
        term = intolerances[i].toLowerCase();
        keywords = ALLERGY_INGREDIENT_KEYWORDS[term];
        if (keywords && keywords.length) {
          for (j = 0; j < keywords.length; j++) {
            if (fullText.indexOf(keywords[j]) !== -1) return false;
          }
        } else if (term === 'tree nut') {
          if (/\b(almond|walnut|pecan|cashew|hazelnut|macadamia|pistachio|brazil nut|pine nut)\b/.test(fullText)) return false;
        } else if (fullText.indexOf(term) !== -1) {
          return false;
        }
      }
    }
    if (diets && diets.length) {
      for (k = 0; k < diets.length; k++) {
        var forbidden = DIET_FORBIDDEN[diets[k]];
        if (forbidden) {
          for (j = 0; j < forbidden.length; j++) {
            if (fullText.indexOf(forbidden[j]) !== -1) return false;
          }
        }
      }
    }
    return true;
  }

  /** Normalize TheMealDB meal to our recipe shape and assign computedDifficulty. */
  function normalizeTheMealDBMeal(m) {
    var ingredients = [];
    for (var i = 1; i <= 20; i++) {
      var ing = m['strIngredient' + i];
      if (ing && String(ing).trim()) ingredients.push({ name: String(ing) });
    }
    var instructions = (m.strInstructions || '').replace(/\r\n/g, ' ').trim();
    var estMinutes = instructions.length < 500 ? 30 : instructions.length < 1200 ? 45 : 60;
    var recipe = {
      id: 'tmb-' + (m.idMeal || ''),
      title: m.strMeal || 'Recipe',
      image: m.strMealThumb || '',
      sourceUrl: m.strSource || m.strYoutube || '#',
      spoonacularSourceUrl: m.strSource || m.strYoutube || '#',
      summary: instructions.slice(0, 180),
      readyInMinutes: estMinutes,
      extendedIngredients: ingredients,
      analyzedInstructions: []
    };
    recipe.computedDifficulty = computeDifficulty(recipe);
    recipe.instructionsText = m.strInstructions || '';
    return recipe;
  }

  /** Fetch recipes from TheMealDB by search query. Returns Promise<recipe[]>. */
  function fetchTheMealDBRecipes(query) {
    if (!query || !query.trim()) return Promise.resolve([]);
    var url = MEALDB_SEARCH_URL + '?s=' + encodeURIComponent(query.trim());
    return fetch(url)
      .then(function (res) { return res.ok ? res.json() : { meals: null }; })
      .then(function (data) {
        var meals = data.meals;
        if (!Array.isArray(meals)) return [];
        return meals.slice(0, 30).map(normalizeTheMealDBMeal);
      })
      .catch(function () { return []; });
  }

  /** Normalize Edamam hit to our recipe shape. Recipes from many websites via Edamam. */
  function normalizeEdamamRecipe(hit) {
    var r = hit && hit.recipe;
    if (!r) return null;
    var ingredients = (r.ingredientLines || []).map(function (line) { return { name: line, original: line }; });
    return {
      id: 'edamam-' + (r.uri ? r.uri.replace(/[^a-z0-9]/gi, '_').slice(-40) : Math.random().toString(36).slice(2)),
      title: r.label || 'Recipe',
      image: r.image || '',
      sourceUrl: r.url || '#',
      spoonacularSourceUrl: r.url || '#',
      summary: (r.label || '') + (r.source ? ' (from ' + r.source + ')' : ''),
      readyInMinutes: r.totalTime ? Math.round(Number(r.totalTime)) : 30,
      extendedIngredients: ingredients,
      analyzedInstructions: [],
      instructionsText: r.url ? 'See full instructions at original recipe: ' + r.url : '',
      source: r.source || 'Edamam',
      computedDifficulty: (r.totalTime && Number(r.totalTime) >= 40) ? 'hard' : (Number(r.totalTime) >= 30 ? 'medium' : 'easy')
    };
  }

  /** Fetch recipes from Edamam (aggregates from many recipe websites). Optional: set EDAMAM_APP_ID and EDAMAM_APP_KEY. */
  function fetchEdamamRecipes(query) {
    if (!EDAMAM_APP_ID || !EDAMAM_APP_KEY || !query || !query.trim()) return Promise.resolve([]);
    var params = new URLSearchParams({
      type: 'public',
      q: query.trim(),
      app_id: EDAMAM_APP_ID,
      app_key: EDAMAM_APP_KEY,
      to: '30'
    });
    return fetch(EDAMAM_SEARCH_URL + '?' + params)
      .then(function (res) { return res.ok ? res.json() : { hits: [] }; })
      .then(function (data) {
        var hits = data.hits || [];
        return hits.map(normalizeEdamamRecipe).filter(Boolean).slice(0, 25);
      })
      .catch(function () { return []; });
  }

  function stripHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = html || '';
    return div.textContent || div.innerText || '';
  }

  function truncateSummary(text, maxLen) {
    const plain = stripHtml(text).trim();
    if (plain.length <= maxLen) return plain;
    return plain.slice(0, maxLen).trim().replace(/\s+\S*$/, '') + '…';
  }

  function showMessage(msg, isError) {
    recipeList.innerHTML = `<p class="recipe-message ${isError ? 'recipe-error' : ''}">${msg}</p>`;
  }

  function showLoading(msg) {
    recipeList.innerHTML = '<p class="recipe-message">' + (msg || 'Searching recipes…') + '</p>';
  }

  /**
   * Ask Gemini to rank recipes by healthiness; returns Promise<recipe[]> in healthiest-first order.
   * On error or no API key, returns recipes unchanged.
   */
  function rankRecipesByHealthWithGemini(recipes) {
    if (!GEMINI_API_KEY || !recipes.length) return Promise.resolve(recipes);
    var maxRecipes = 30;
    var list = recipes.slice(0, maxRecipes);
    var lines = list.map(function (r, i) {
      var title = (r.title || 'Recipe').replace(/\n/g, ' ');
      var summary = truncateSummary(r.summary || '', 120).replace(/\n/g, ' ');
      return i + ': ' + title + ' — ' + summary;
    });
    var prompt = 'You are a nutrition expert. Rank these recipes from HEALTHIEST to LEAST healthy.\n' +
      'Consider: whole foods, vegetables/fruits, lean protein, fiber, low added sugar, low sodium, balanced nutrients, minimal processed ingredients.\n\n' +
      'Recipes (index : title — summary):\n' + lines.join('\n') + '\n\n' +
      'Reply with ONLY a JSON array of the indices in order (healthiest first, then next, etc.), e.g. [2, 0, 1, 5, 3, 4]. No other text.';

    return fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + GEMINI_API_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 512 }
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var raw = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0];
        var text = (raw && raw.text ? raw.text : '').trim();
        if (!text) return recipes;
        var first = text.indexOf('[');
        var last = text.lastIndexOf(']');
        var jsonStr = (first >= 0 && last > first) ? text.slice(first, last + 1) : text;
        var order;
        try {
          order = JSON.parse(jsonStr);
        } catch (e) {
          return recipes;
        }
        if (!Array.isArray(order) || order.length === 0) return recipes;
        var reordered = [];
        var used = {};
        order.forEach(function (idx) {
          var i = parseInt(idx, 10);
          if (i >= 0 && i < list.length && !used[i]) {
            used[i] = true;
            reordered.push(list[i]);
          }
        });
        list.forEach(function (r, i) {
          if (!used[i]) reordered.push(r);
        });
        return recipes.length <= maxRecipes ? reordered : reordered.concat(recipes.slice(maxRecipes));
      })
      .catch(function () { return recipes; });
  }

  /**
   * Ask Gemini to classify each recipe's cooking difficulty as easy, medium, or hard.
   * Sets recipe.computedDifficulty for each; returns Promise<recipe[]>.
   */
  function classifyDifficultyWithGemini(recipes) {
    if (!GEMINI_API_KEY || !recipes.length) return Promise.resolve(recipes);
    var maxRecipes = 30;
    var list = recipes.slice(0, maxRecipes);
    var lines = list.map(function (r, i) {
      var title = (r.title || 'Recipe').replace(/\n/g, ' ');
      var summary = truncateSummary(r.summary || '', 100).replace(/\n/g, ' ');
      var time = r.readyInMinutes != null ? r.readyInMinutes + ' min' : (r.totalTime ? r.totalTime + ' min' : '');
      return i + ': ' + title + ' — ' + summary + (time ? ' (Time: ' + time + ')' : '');
    });
    var prompt = 'You are a cooking expert. Classify each recipe\'s COOKING DIFFICULTY as exactly one of: easy, medium, hard.\n' +
      'Consider: number of ingredients, steps complexity, cooking techniques (e.g. baking, frying, multi-step), and time. Easy = simple, few ingredients, beginner-friendly. Hard = many steps or advanced techniques.\n\n' +
      'Recipes (index : title — summary):\n' + lines.join('\n') + '\n\n' +
      'Reply with ONLY a JSON array of strings, one per recipe in order: ["easy","medium","hard",...]. No other text.';

    return fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + GEMINI_API_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 512 }
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var raw = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0];
        var text = (raw && raw.text ? raw.text : '').trim();
        if (!text) return recipes;
        var first = text.indexOf('[');
        var last = text.lastIndexOf(']');
        var jsonStr = (first >= 0 && last > first) ? text.slice(first, last + 1) : text;
        var difficulties;
        try {
          difficulties = JSON.parse(jsonStr);
        } catch (e) {
          return recipes;
        }
        if (!Array.isArray(difficulties) || difficulties.length === 0) return recipes;
        list.forEach(function (r, i) {
          var d = (difficulties[i] != null ? String(difficulties[i]) : '').toLowerCase();
          if (d === 'easy' || d === 'medium' || d === 'hard') r.computedDifficulty = d;
        });
        return recipes;
      })
      .catch(function () { return recipes; });
  }


  var lastRenderedRecipes = [];
  var lastSearchQuery = '';

  function openRecipeDetail(index) {
    var recipe = lastRenderedRecipes[index];
    if (!recipe) return;
    try {
      sessionStorage.setItem('recipeDetail', JSON.stringify(recipe));
      sessionStorage.setItem('recipeSearchResults', JSON.stringify(lastRenderedRecipes));
      sessionStorage.setItem('recipeSearchQuery', lastSearchQuery);
    } catch (e) {}
    window.location.href = 'recipe-detail.html';
  }

  function renderRecipes(recipes) {
    if (!recipes.length) {
      showMessage('No recipes found. Try another dish.');
      return;
    }
    lastRenderedRecipes = recipes;

    var hasDietaryRestrictions = !isDietaryNoneChecked();
    var dietsFilter = getSelectedDietsForFilter();
    var intolerances = getSelectedIntolerances();

    var cardsHtml = recipes
      .map(function (r, index) {
        const summary = truncateSummary(r.summary || '', 180);
        const time = r.readyInMinutes != null ? r.readyInMinutes + ' min' : '—';
        const img = r.image || '';
        const title = (r.title || 'Recipe').replace(/</g, '&lt;');
        const mayContainUnwanted = hasDietaryRestrictions && !recipeMatchesDietary(r, dietsFilter, intolerances);
        const warningHtml = mayContainUnwanted
          ? '<p class="recipe-card-dietary-warning" aria-label="Dietary warning"><span class="recipe-card-dietary-warning-icon" aria-hidden="true">⚠</span> There might be some raw material you don\'t eat in this recipe.</p>'
          : '';

        return (
          '<div class="recipe-card-wrap">' +
          '<div class="recipe-card recipe-card--clickable" data-recipe-index="' + index + '" role="button" tabindex="0">' +
          '<div class="recipe-card-image" style="background-image:url(\'' +
          img +
          '\')"></div>' +
          '<div class="recipe-card-body">' +
          '<h3 class="recipe-card-title">' +
          title +
          '</h3>' +
          '<p class="recipe-card-time">⏱ ' +
          time +
          '</p>' +
          '<p class="recipe-card-summary">' +
          summary +
          '</p>' +
          '<span class="recipe-card-source">View ingredients & steps →</span>' +
          '</div></div>' +
          warningHtml +
          '</div>'
        );
      })
      .join('');

    recipeList.innerHTML = cardsHtml;

    recipeList.querySelectorAll('.recipe-card--clickable').forEach(function (card) {
      var idx = parseInt(card.getAttribute('data-recipe-index'), 10);
      card.addEventListener('click', function () { openRecipeDetail(idx); });
      card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRecipeDetail(idx); } });
    });
  }

  /**
   * Score recipe for "healthy" per our definition: built around plants,
   * high protein, healthy fat, low calories — as many as possible.
   */
  function healthyScore(r) {
    var score = 0;
    score += Number(r.healthScore) || 0;
    if (r.veryHealthy === true) score += 35;
    if (r.vegetarian === true) score += 28;
    if (r.vegan === true) score += 28;
    var nutrients = (r.nutrition && r.nutrition.nutrients) || [];
    var protein = 0, fiber = 0, calories = 0, fat = 0, saturatedFat = 0;
    nutrients.forEach(function (n) {
      var name = (n.name || '').toLowerCase();
      var amount = Number(n.amount) || 0;
      if (name === 'protein') protein = amount;
      if (name === 'fiber') fiber = amount;
      if (name === 'calories') calories = amount;
      if (name === 'fat') fat = amount;
      if (name === 'saturated fat') saturatedFat = amount;
    });
    score += Math.min(protein * 1, 35);
    score += Math.min(fiber * 2, 25);
    score += Math.max(0, 30 - calories / 20);
    score += Math.min(fat * 0.5, 12);
    score -= Math.min(saturatedFat * 0.4, 15);
    return score;
  }

  function doSearch(query) {
    var q = (query != null ? String(query) : '').trim();
    if (!q) {
      showMessage('Type a dish name and press Enter.');
      return;
    }
    var p = window.__recipeDietarySyncPromise;
    if (p) {
      showLoading();
      p.then(function () {
        window.__recipeDietarySyncPromise = null;
        doSearchRun(q);
      }).catch(function () {
        window.__recipeDietarySyncPromise = null;
        doSearchRun(q);
      });
      return;
    }
    doSearchRun(q);
  }

  function doSearchRun(q) {
    lastSearchQuery = q;
    var difficultyInput = document.getElementById('recipeDifficulty');
    var activeDiffBtn = document.querySelector('.recipe-difficulty-btn.active');
    var difficultyForSearch = (difficultyInput && difficultyInput.value) || (activeDiffBtn && activeDiffBtn.getAttribute('data-difficulty')) || selectedDifficulty || 'all';

    showLoading();

    var spoonacularSearchParams = API_KEY
      ? new URLSearchParams({
          apiKey: API_KEY,
          query: q,
          number: '45',
          addRecipeInformation: 'false',
          maxReadyTime: '50',
        })
      : null;
    if (spoonacularSearchParams) {
      var diet = getSelectedDiet();
      if (diet) spoonacularSearchParams.set('diet', diet);
      var intolerances = getSelectedIntolerances();
      if (intolerances.length) spoonacularSearchParams.set('intolerances', intolerances.join(','));
    }

    function getErrorMessage(res) {
      if (res.status === 401) return 'Invalid API key. Get a free key at spoonacular.com/food-api/console';
      if (res.status === 402) return 'API quota exceeded. Try again later or check your Spoonacular plan.';
      return res.statusText || 'Request failed';
    }

    /** Fetch Spoonacular recipe details by IDs; returns Promise<recipe[]> with computedDifficulty. */
    function fetchSpoonacularBulk(ids) {
      if (!ids.length) return Promise.resolve([]);
      var bulkParams = new URLSearchParams({
        apiKey: API_KEY,
        ids: ids.join(','),
        includeNutrition: 'false',
      });
      return fetch(INFO_URL + '?' + bulkParams)
        .then(function (res) {
          if (!res.ok) throw new Error(getErrorMessage(res));
          return res.json();
        })
        .then(function (details) {
          var list = Array.isArray(details) ? details : [];
          list.forEach(function (r) {
            r.computedDifficulty = computeDifficulty(r);
          });
          return list;
        });
    }

    var spoonacularPromise = spoonacularSearchParams
      ? fetch(SEARCH_URL + '?' + spoonacularSearchParams)
          .then(function (res) {
            if (!res.ok) throw new Error(getErrorMessage(res));
            return res.json();
          })
          .then(function (data) {
            var results = data.results || [];
            var ids = results.map(function (r) { return r.id; });
            return fetchSpoonacularBulk(ids);
          })
          .catch(function (err) {
            var isQuota = err && (err.status === 402 || (err.message && err.message.indexOf('quota') !== -1));
            if (isQuota) throw err;
            return [];
          })
      : Promise.resolve([]);

    Promise.all([spoonacularPromise, fetchTheMealDBRecipes(q), fetchEdamamRecipes(q)])
      .then(function (arrays) {
        var spoonacularList = arrays[0] || [];
        var themealdbList = arrays[1] || [];
        var edamamList = arrays[2] || [];
        var combined = spoonacularList.concat(themealdbList).concat(edamamList);

        var difficultyFilter = difficultyForSearch || selectedDifficulty || 'all';
        var wantHealthy = healthyCheckbox && healthyCheckbox.checked;

        if (combined.length === 0) {
          renderRecipes(combined);
          return;
        }
        showLoading('Classifying difficulty…');
        return classifyDifficultyWithGemini(combined).then(function (classified) {
          combined = classified;
          if (difficultyFilter && difficultyFilter !== 'all') {
            combined = combined.filter(function (r) { return r.computedDifficulty === difficultyFilter; });
          }
          if (wantHealthy && combined.length > 0 && GEMINI_API_KEY) {
            showLoading('Ranking by health…');
            return rankRecipesByHealthWithGemini(combined).then(function (sorted) {
              renderRecipes(sorted);
            });
          }
          renderRecipes(combined);
        });
      })
      .catch(function (err) {
        var is401 = err && (err.status === 401 || (err.message && err.message.indexOf('Invalid API key') !== -1));
        if (is401) {
          recipeList.innerHTML =
            '<p class="recipe-message recipe-error">Spoonacular API key invalid or expired (401).</p>' +
            '<p class="recipe-message">Get a free key and replace it in <code>recipes.js</code>: <a href="https://spoonacular.com/food-api/console" target="_blank" rel="noopener noreferrer">spoonacular.com/food-api/console</a></p>';
          return;
        }
        var isQuotaExceeded = err && (err.status === 402 || (err.message && err.message.indexOf('quota') !== -1));
        if (isQuotaExceeded) {
          showMessage('Recipe API limit reached for today. Try again tomorrow.', true);
          return;
        }
        var msg = err && err.message ? err.message : 'Could not load recipes. Check your API key and connection.';
        showMessage(msg, true);
      });
  }

  searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      doSearch(searchInput.value);
    }
  });

  if (submitBtn) {
    submitBtn.addEventListener('click', function () {
      doSearch(searchInput.value);
    });
  }
  if (submitMainBtn) {
    submitMainBtn.addEventListener('click', function () {
      doSearch(searchInput.value);
    });
  }
})();
