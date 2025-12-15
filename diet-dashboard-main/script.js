// -----------------------------
// Authentication Check
// -----------------------------
function checkAuth() {
  const token = localStorage.getItem("auth_token");
  const userName = localStorage.getItem("user_name");

  if (!token) {
    window.location.href = "login.html";
    return false;
  }

  document.getElementById("user-name").textContent = userName || "User";
  return true;
}

document.getElementById("logout-btn").addEventListener("click", () => {
  localStorage.clear();
  window.location.href = "login.html";
});

if (!checkAuth()) {
  throw new Error("Not authenticated");
}
// -----------------------------
// Azure Function URL
// -----------------------------
const AZURE_FUNCTION_URL =
  "https://diet-analysis-sfunc-dwb6aghqdsapgbbv.canadacentral-01.azurewebsites.net/api/processdietdata";

// -----------------------------
// Global variables
// -----------------------------
let nutritionData = null;
let currentPage = 1;
const recipesPerPage = 10;
let currentDietFilter = "all";
let currentSearchKeyword = "";

// Chart instances
let barChart = null;
let pieChart = null;
let scatterChart = null;
let lineChart = null;

// -----------------------------
// UI Helper Functions
// -----------------------------
const el = (id) => document.getElementById(id);

function showLoading(isLoading) {
  el("loading-overlay").classList.toggle("hidden", !isLoading);
}

function updateStatus(statusText, color = "text-green-600") {
  const statusEl = el("data-status");
  statusEl.textContent = statusText;
  statusEl.className = `text-3xl font-bold ${color}`;
}

// -----------------------------
// Fetch Data from Azure Function
// -----------------------------
async function fetchData(dietType = "all", searchKeyword = "", page = 1) {
  try {
    showLoading(true);
    updateStatus("⏳ Loading...", "text-orange-600");

    const params = new URLSearchParams({
      diet_type: dietType,
      search: searchKeyword,
      page: page.toString(),
      per_page: recipesPerPage.toString(),
    });

    const token = localStorage.getItem("auth_token");

    const response = await fetch(`${AZURE_FUNCTION_URL}?${params}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        localStorage.clear();
        window.location.href = "login.html";
        return;
      }
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) throw new Error("Invalid data");

    nutritionData = data;
    updateMetadata();
    populateFilter();
    renderAll();
    updateStatus("✅ Cached", "text-green-600");
  } catch (err) {
    console.error("Error:", err);
    updateStatus("❌ Error", "text-red-600");
    alert("Error: " + err.message);
  } finally {
    showLoading(false);
  }
}

// -----------------------------
// Metadata + Filters
// -----------------------------
function updateMetadata() {
  el("total-recipes").textContent = nutritionData.total_recipes || "--";
  el("diet-types").textContent = (nutritionData.diet_types || []).length;
  el("exec-time").textContent = new Date().toLocaleTimeString();
}

function populateFilter() {
  const select = el("diet-filter");
  select.innerHTML = "<option value='all'>All Diet Types</option>";
  (nutritionData.diet_types || []).forEach((d) => {
    const opt = document.createElement("option");
    opt.value = d;
    opt.textContent = d;
    select.appendChild(opt);
  });
}

// -----------------------------
// Renderers
// -----------------------------
function renderAll(dietType = "all") {
  renderCharts(dietType);
  renderTable(dietType);
}

function renderCharts(dietType = "all") {
  renderBarChart(dietType);
  renderPieChart(dietType);
  renderScatterPlot(dietType);
  renderLineChart();
}

// -----------------------------
// Charts (Animated & Responsive)
// -----------------------------
const animationConfig = {
  duration: 1200,
  easing: "easeOutQuart",
};

function renderBarChart(dietType) {
  const ctx = el("barChart").getContext("2d");
  if (barChart) barChart.destroy();

  const avg = nutritionData.average_macronutrients || {};
  const labels = dietType === "all" ? Object.keys(avg) : [dietType];
  const proteins = labels.map((l) => avg[l]?.protein || 0);
  const carbs = labels.map((l) => avg[l]?.carbs || 0);
  const fats = labels.map((l) => avg[l]?.fat || 0);

  barChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Protein (g)",
          data: proteins,
          backgroundColor: "rgba(54,162,235,0.7)",
        },
        {
          label: "Carbs (g)",
          data: carbs,
          backgroundColor: "rgba(255,206,86,0.7)",
        },
        {
          label: "Fat (g)",
          data: fats,
          backgroundColor: "rgba(255,99,132,0.7)",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animationConfig,
      plugins: {
        legend: { position: "top" },
        title: { display: true, text: "Average Macronutrients by Diet Type" },
      },
    },
  });
}

// Pie Chart with percentage tooltips
function renderPieChart(dietType) {
  const ctx = el("pieChart").getContext("2d");
  if (pieChart) pieChart.destroy();

  const counts = nutritionData.recipe_counts || {};
  const labels = dietType === "all" ? Object.keys(counts) : [dietType];
  const values =
    dietType === "all" ? Object.values(counts) : [counts[dietType] || 0];
  const total = values.reduce((a, b) => a + b, 0);

  pieChart = new Chart(ctx, {
    type: "pie",
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: [
            "#3B82F6",
            "#10B981",
            "#F59E0B",
            "#EF4444",
            "#8B5CF6",
          ],
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animationConfig,
      plugins: {
        tooltip: {
          callbacks: {
            label: function (context) {
              const label = context.label || "";
              const value = context.raw || 0;
              const pct = total ? ((value / total) * 100).toFixed(1) : 0;
              return `${label}: ${value} (${pct}%)`;
            },
          },
        },
        title: { display: true, text: "Recipe Distribution by Diet Type" },
      },
    },
  });
}

// Scatter Plot (Protein vs Calories)
function renderScatterPlot(dietType) {
  const ctx = el("scatterPlot").getContext("2d");
  if (scatterChart) scatterChart.destroy();

  const all = nutritionData.top_protein_recipes || [];
  const filtered =
    dietType === "all" ? all : all.filter((r) => r.Diet_type === dietType);

  const points = filtered.map((r) => ({
    x: r["Calories"] || r["Calories(kcal)"] || r["Energy(Kcal)"] || 0,
    y: r["Protein(g)"] || 0,
    label: r.Recipe_name || "Unknown",
  }));

  scatterChart = new Chart(ctx, {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "Protein vs Calories",
          data: points,
          backgroundColor: "rgba(99,102,241,0.7)",
          borderColor: "rgba(79,70,229,1)",
          borderWidth: 1.5,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      animation: animationConfig,
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx) =>
              `${ctx.raw.label}: Protein ${ctx.raw.y.toFixed(1)}g, Calories ${
                ctx.raw.x
              }`,
          },
        },
        title: { display: true, text: "Protein vs Calories (Top Recipes)" },
      },
      scales: {
        x: { title: { display: true, text: "Calories" } },
        y: { title: { display: true, text: "Protein (g)" }, beginAtZero: true },
      },
    },
  });
}

function renderLineChart() {
  const ctx = el("lineChart").getContext("2d");
  if (lineChart) lineChart.destroy();

  const dist = nutritionData.cuisine_distribution || {};

  lineChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: Object.keys(dist),
      datasets: [
        {
          label: "Recipes",
          data: Object.values(dist),
          borderColor: "#10B981",
          backgroundColor: "rgba(16,185,129,0.3)",
          fill: true,
          tension: 0.4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animationConfig,
      plugins: {
        title: { display: true, text: "Cuisine Distribution" },
      },
      scales: { y: { beginAtZero: true } },
    },
  });
}

// -----------------------------
// Table + Pagination
// -----------------------------
function renderTable(dietType) {
  const table = el("recipes-table");
  table.innerHTML = "";

  const all = nutritionData.top_protein_recipes || [];
  const filtered =
    dietType === "all" ? all : all.filter((r) => r.Diet_type === dietType);

  const totalPages = Math.ceil(filtered.length / recipesPerPage);
  if (currentPage > totalPages) currentPage = 1;

  const start = (currentPage - 1) * recipesPerPage;
  const pageData = filtered.slice(start, start + recipesPerPage);

  if (!pageData.length) {
    table.innerHTML =
      "<tr><td colspan='4' class='px-6 py-4 text-center text-gray-500'>No recipes found.</td></tr>";
    el("current-page").textContent = currentPage;
    return;
  }

  pageData.forEach((r, i) => {
    const row = document.createElement("tr");
    row.style.setProperty("--i", i + 1);
    row.innerHTML = `
    <td class='px-6 py-4'>${r.Recipe_name}</td>
    <td class='px-6 py-4'>${r.Diet_type}</td>
    <td class='px-6 py-4'>${r["Protein(g)"]}</td>
    <td class='px-6 py-4'>${
      r.Cuisine || r.Cuisine_type || r["Cuisine "] || "N/A"
    }</td>
  `;
    table.appendChild(row);
  });

  el("current-page").textContent = currentPage;
  el("prev-btn").style.visibility = totalPages > 1 ? "visible" : "hidden";
  el("next-btn").style.visibility = totalPages > 1 ? "visible" : "hidden";
  el("prev-btn").disabled = currentPage <= 1;
  el("next-btn").disabled = currentPage >= totalPages;
}

// -----------------------------
// Events
// -----------------------------
el("refresh-btn").addEventListener("click", () => {
  currentPage = 1;
  fetchData(currentDietFilter, currentSearchKeyword, currentPage);
});

el("diet-filter").addEventListener("change", (e) => {
  currentDietFilter = e.target.value;
  currentPage = 1;
  fetchData(currentDietFilter, currentSearchKeyword, currentPage);
});

el("prev-btn").addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage--;
    renderTable(el("diet-filter").value);
  }
});

el("next-btn").addEventListener("click", () => {
  currentPage++;
  renderTable(el("diet-filter").value);
});

// Auto-load on page ready
window.addEventListener("load", fetchData);

// -----------------------------
// Search and Filter Events
// -----------------------------
el("search-btn").addEventListener("click", () => {
  currentSearchKeyword = el("search-input").value.trim();
  currentDietFilter = el("diet-filter").value;
  currentPage = 1;
  fetchData(currentDietFilter, currentSearchKeyword, currentPage);
});

el("search-input").addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    el("search-btn").click();
  }
});

el("reset-btn").addEventListener("click", () => {
  el("search-input").value = "";
  el("diet-filter").value = "all";
  currentSearchKeyword = "";
  currentDietFilter = "all";
  currentPage = 1;
  fetchData(currentDietFilter, currentSearchKeyword, currentPage);
});
