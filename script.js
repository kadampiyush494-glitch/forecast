/**
 * WeatherDash - script.js
 * Modular structure: Config → Utils → API → Storage → UI → App
 */

// ============================================================
// CONFIG
// ============================================================
const CONFIG = {
  API_KEY: 'f9e6abf89dccf1aaa7133630394b6793', // <-- Replace with your OpenWeatherMap API key
  BASE_URL: 'https://api.openweathermap.org/data/2.5',
  ICON_URL: 'https://openweathermap.org/img/wn',
  MAX_HISTORY: 8,
  DEBOUNCE_DELAY: 500,
};

// ============================================================
// UTILS
// ============================================================
const Utils = {
  /**
   * Debounce: delays fn execution until after `delay` ms of inactivity
   */
  debounce(fn, delay) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  },

  /** Convert Kelvin to Celsius */
  kelvinToCelsius(k) {
    return Math.round(k - 273.15);
  },

  /** Convert Celsius to Fahrenheit */
  celsiusToFahrenheit(c) {
    return Math.round((c * 9) / 5 + 32);
  },

  /** Format a Unix timestamp to a readable time string */
  formatTime(unix, timezoneOffset = 0) {
    const date = new Date((unix + timezoneOffset) * 1000);
    return date.toUTCString().slice(17, 22); // HH:MM
  },

  /** Format a Unix timestamp to a short date string */
  formatDate(unix) {
    return new Date(unix * 1000).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  },

  /** Format a Unix timestamp to weekday name */
  formatDay(unix) {
    return new Date(unix * 1000).toLocaleDateString('en-US', { weekday: 'short' });
  },

  /** Format a Unix timestamp to hour string */
  formatHour(unix) {
    return new Date(unix * 1000).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  },

  /** Map OWM weather condition to a CSS class for background theming */
  getWeatherClass(condition) {
    const map = {
      Clear: 'weather-clear',
      Clouds: 'weather-clouds',
      Rain: 'weather-rain',
      Drizzle: 'weather-drizzle',
      Thunderstorm: 'weather-thunderstorm',
      Snow: 'weather-snow',
      Mist: 'weather-mist',
      Fog: 'weather-fog',
      Haze: 'weather-mist',
      Smoke: 'weather-mist',
      Dust: 'weather-mist',
      Sand: 'weather-mist',
      Ash: 'weather-mist',
      Squall: 'weather-rain',
      Tornado: 'weather-thunderstorm',
    };
    return map[condition] || 'weather-default';
  },

  /** Build OWM icon URL */
  iconUrl(code, size = '2x') {
    return `${CONFIG.ICON_URL}/${code}@${size}.png`;
  },
};

// ============================================================
// API
// ============================================================
const API = {
  /** Fetch current weather + forecast by city name */
  async getByCity(city) {
    return await API._fetchBoth(`q=${encodeURIComponent(city)}`);
  },

  /** Fetch current weather + forecast by coordinates */
  async getByCoords(lat, lon) {
    return await API._fetchBoth(`lat=${lat}&lon=${lon}`);
  },

  /** Internal: fetch both current and forecast in parallel */
  async _fetchBoth(query) {
    const [currentRes, forecastRes] = await Promise.all([
      fetch(`${CONFIG.BASE_URL}/weather?${query}&appid=${CONFIG.API_KEY}`),
      fetch(`${CONFIG.BASE_URL}/forecast?${query}&appid=${CONFIG.API_KEY}`),
    ]);

    if (!currentRes.ok) {
      const err = await currentRes.json();
      throw new Error(err.message || 'City not found');
    }
    if (!forecastRes.ok) {
      const err = await forecastRes.json();
      throw new Error(err.message || 'Forecast unavailable');
    }

    const current = await currentRes.json();
    const forecast = await forecastRes.json();
    return { current, forecast };
  },
};

// ============================================================
// STORAGE (localStorage)
// ============================================================
const Storage = {
  HISTORY_KEY: 'weatherdash_history',
  THEME_KEY: 'weatherdash_theme',
  UNIT_KEY: 'weatherdash_unit',

  getHistory() {
    try {
      return JSON.parse(localStorage.getItem(this.HISTORY_KEY)) || [];
    } catch {
      return [];
    }
  },

  addToHistory(city) {
    let history = this.getHistory();
    // Remove duplicate (case-insensitive) and prepend
    history = history.filter((c) => c.toLowerCase() !== city.toLowerCase());
    history.unshift(city);
    if (history.length > CONFIG.MAX_HISTORY) history = history.slice(0, CONFIG.MAX_HISTORY);
    localStorage.setItem(this.HISTORY_KEY, JSON.stringify(history));
  },

  removeFromHistory(city) {
    let history = this.getHistory().filter((c) => c.toLowerCase() !== city.toLowerCase());
    localStorage.setItem(this.HISTORY_KEY, JSON.stringify(history));
  },

  getTheme() {
    return localStorage.getItem(this.THEME_KEY) || 'light';
  },

  setTheme(theme) {
    localStorage.setItem(this.THEME_KEY, theme);
  },

  getUnit() {
    return localStorage.getItem(this.UNIT_KEY) || 'C';
  },

  setUnit(unit) {
    localStorage.setItem(this.UNIT_KEY, unit);
  },
};

// ============================================================
// UI
// ============================================================
const UI = {
  // DOM refs
  els: {
    body: document.body,
    html: document.documentElement,
    searchInput: document.getElementById('search-input'),
    searchBtn: document.getElementById('search-btn'),
    locationBtn: document.getElementById('location-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    unitToggle: document.getElementById('unit-toggle'),
    unitLabel: document.getElementById('unit-label'),
    searchHistory: document.getElementById('search-history'),
    errorMsg: document.getElementById('error-msg'),
    errorText: document.getElementById('error-text'),
    loader: document.getElementById('loader'),
    mainContent: document.getElementById('main-content'),
    welcomeState: document.getElementById('welcome-state'),
    // Current weather
    cityName: document.getElementById('city-name'),
    currentDate: document.getElementById('current-date'),
    weatherIcon: document.getElementById('weather-icon'),
    weatherDesc: document.getElementById('weather-desc'),
    currentTemp: document.getElementById('current-temp'),
    feelsLike: document.getElementById('feels-like'),
    humidity: document.getElementById('humidity'),
    windSpeed: document.getElementById('wind-speed'),
    pressure: document.getElementById('pressure'),
    sunrise: document.getElementById('sunrise'),
    sunset: document.getElementById('sunset'),
    // Forecast
    hourlyContainer: document.getElementById('hourly-container'),
    forecastContainer: document.getElementById('forecast-container'),
  },

  chartInstance: null,

  showLoader() {
    this.els.loader.classList.remove('hidden');
    this.els.mainContent.classList.add('hidden');
    this.els.welcomeState.classList.add('hidden');
    this.els.errorMsg.classList.add('hidden');
  },

  hideLoader() {
    this.els.loader.classList.add('hidden');
  },

  showError(msg) {
    this.els.errorText.textContent = msg;
    this.els.errorMsg.classList.remove('hidden');
    this.els.mainContent.classList.add('hidden');
    this.els.welcomeState.classList.add('hidden');
  },

  hideError() {
    this.els.errorMsg.classList.add('hidden');
  },

  showMain() {
    this.els.mainContent.classList.remove('hidden');
    this.els.welcomeState.classList.add('hidden');
    this.els.errorMsg.classList.add('hidden');
  },

  /** Apply weather-based background class */
  setWeatherBackground(condition) {
    const weatherClasses = [
      'weather-clear', 'weather-clouds', 'weather-rain', 'weather-drizzle',
      'weather-thunderstorm', 'weather-snow', 'weather-mist', 'weather-fog', 'weather-default',
    ];
    this.els.body.classList.remove(...weatherClasses);
    this.els.body.classList.add(Utils.getWeatherClass(condition));
  },

  /** Render current weather panel */
  renderCurrent(data, unit) {
    const { name, main, weather, wind, sys, timezone } = data;
    const tempC = Utils.kelvinToCelsius(main.temp);
    const feelsC = Utils.kelvinToCelsius(main.feels_like);
    const displayTemp = unit === 'C' ? tempC : Utils.celsiusToFahrenheit(tempC);
    const displayFeels = unit === 'C' ? feelsC : Utils.celsiusToFahrenheit(feelsC);
    const unitSym = unit === 'C' ? '°C' : '°F';

    this.els.cityName.textContent = `${name}, ${sys.country}`;
    this.els.currentDate.textContent = Utils.formatDate(data.dt);
    this.els.weatherIcon.src = Utils.iconUrl(weather[0].icon, '4x');
    this.els.weatherIcon.alt = weather[0].description;
    this.els.weatherDesc.textContent = weather[0].description;
    this.els.currentTemp.textContent = `${displayTemp}${unitSym}`;
    this.els.feelsLike.textContent = `${displayFeels}${unitSym}`;
    this.els.humidity.textContent = `${main.humidity}%`;
    this.els.windSpeed.textContent = `${Math.round(wind.speed * 3.6)} km/h`;
    this.els.pressure.textContent = `${main.pressure} hPa`;
    this.els.sunrise.textContent = Utils.formatTime(sys.sunrise, timezone);
    this.els.sunset.textContent = Utils.formatTime(sys.sunset, timezone);

    this.setWeatherBackground(weather[0].main);
  },

  /** Render hourly forecast (next 8 slots = 24h) */
  renderHourly(forecastData, unit) {
    const slots = forecastData.list.slice(0, 8);
    this.els.hourlyContainer.innerHTML = slots
      .map((slot) => {
        const tempC = Utils.kelvinToCelsius(slot.main.temp);
        const temp = unit === 'C' ? tempC : Utils.celsiusToFahrenheit(tempC);
        const unitSym = unit === 'C' ? '°C' : '°F';
        return `
          <div class="hourly-card">
            <div class="hour">${Utils.formatHour(slot.dt)}</div>
            <img src="${Utils.iconUrl(slot.weather[0].icon)}" alt="${slot.weather[0].description}" />
            <div class="hourly-temp">${temp}${unitSym}</div>
          </div>`;
      })
      .join('');
  },

  /** Render 5-day forecast (one entry per day at noon) */
  renderForecast(forecastData, unit) {
    // Group by day, pick the entry closest to noon
    const days = {};
    forecastData.list.forEach((item) => {
      const date = new Date(item.dt * 1000);
      const dayKey = date.toISOString().slice(0, 10);
      const hour = date.getUTCHours();
      if (!days[dayKey] || Math.abs(hour - 12) < Math.abs(new Date(days[dayKey].dt * 1000).getUTCHours() - 12)) {
        days[dayKey] = item;
      }
    });

    // Also compute min/max per day
    const minMax = {};
    forecastData.list.forEach((item) => {
      const dayKey = new Date(item.dt * 1000).toISOString().slice(0, 10);
      if (!minMax[dayKey]) minMax[dayKey] = { min: item.main.temp_min, max: item.main.temp_max };
      else {
        minMax[dayKey].min = Math.min(minMax[dayKey].min, item.main.temp_min);
        minMax[dayKey].max = Math.max(minMax[dayKey].max, item.main.temp_max);
      }
    });

    const unitSym = unit === 'C' ? '°C' : '°F';
    const convert = (k) => {
      const c = Utils.kelvinToCelsius(k);
      return unit === 'C' ? c : Utils.celsiusToFahrenheit(c);
    };

    const dayEntries = Object.values(days).slice(0, 5);
    this.els.forecastContainer.innerHTML = dayEntries
      .map((item) => {
        const dayKey = new Date(item.dt * 1000).toISOString().slice(0, 10);
        const mm = minMax[dayKey] || { min: item.main.temp, max: item.main.temp };
        return `
          <div class="forecast-card">
            <div class="forecast-day">${Utils.formatDay(item.dt)}</div>
            <img src="${Utils.iconUrl(item.weather[0].icon, '2x')}" alt="${item.weather[0].description}" />
            <div class="forecast-desc">${item.weather[0].description}</div>
            <div class="forecast-temps">
              <span class="temp-max">${convert(mm.max)}${unitSym}</span>
              <span class="temp-min">${convert(mm.min)}${unitSym}</span>
            </div>
          </div>`;
      })
      .join('');
  },

  /** Render temperature trend chart for next 24h */
  renderChart(forecastData, unit) {
    const slots = forecastData.list.slice(0, 8);
    const labels = slots.map((s) => Utils.formatHour(s.dt));
    const temps = slots.map((s) => {
      const c = Utils.kelvinToCelsius(s.main.temp);
      return unit === 'C' ? c : Utils.celsiusToFahrenheit(c);
    });
    const unitSym = unit === 'C' ? '°C' : '°F';

    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }

    const ctx = document.getElementById('temp-chart').getContext('2d');
    this.chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: `Temperature (${unitSym})`,
            data: temps,
            borderColor: 'rgba(255,255,255,0.9)',
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderWidth: 2.5,
            pointBackgroundColor: 'rgba(255,255,255,1)',
            pointRadius: 5,
            pointHoverRadius: 7,
            fill: true,
            tension: 0.4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: 'rgba(255,255,255,0.8)', font: { size: 12 } } },
          tooltip: {
            backgroundColor: 'rgba(0,0,0,0.6)',
            titleColor: '#fff',
            bodyColor: '#fff',
          },
        },
        scales: {
          x: {
            ticks: { color: 'rgba(255,255,255,0.7)', font: { size: 11 } },
            grid: { color: 'rgba(255,255,255,0.1)' },
          },
          y: {
            ticks: {
              color: 'rgba(255,255,255,0.7)',
              font: { size: 11 },
              callback: (v) => `${v}${unitSym}`,
            },
            grid: { color: 'rgba(255,255,255,0.1)' },
          },
        },
      },
    });
  },

  /** Render search history tags */
  renderHistory() {
    const history = Storage.getHistory();
    const container = this.els.searchHistory;
    if (!history.length) {
      container.classList.add('hidden');
      return;
    }
    container.classList.remove('hidden');
    container.innerHTML = history
      .map(
        (city) => `
        <span class="history-tag" data-city="${city}">
          <i class="fa-solid fa-clock-rotate-left" style="font-size:0.7rem;opacity:0.6"></i>
          ${city}
          <i class="fa-solid fa-xmark remove-tag" data-remove="${city}"></i>
        </span>`
      )
      .join('');
  },

  /** Apply theme to html element */
  applyTheme(theme) {
    this.els.html.setAttribute('data-theme', theme);
    const icon = this.els.themeToggle.querySelector('i');
    icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  },

  /** Apply unit label */
  applyUnit(unit) {
    this.els.unitLabel.textContent = unit === 'C' ? '°F' : '°C'; // shows what it will switch TO
  },
};

// ============================================================
// APP (orchestrator)
// ============================================================
const App = {
  currentData: null, // { current, forecast }
  unit: Storage.getUnit(),
  theme: Storage.getTheme(),
  lastQuery: null, // prevent duplicate requests

  init() {
    // Apply saved preferences
    UI.applyTheme(this.theme);
    UI.applyUnit(this.unit);
    UI.renderHistory();

    // Event listeners
    UI.els.searchBtn.addEventListener('click', () => this.handleSearch());
    UI.els.searchInput.addEventListener(
      'keydown',
      this.debouncedKeydown.bind(this)
    );
    UI.els.locationBtn.addEventListener('click', () => this.handleLocation());
    UI.els.themeToggle.addEventListener('click', () => this.toggleTheme());
    UI.els.unitToggle.addEventListener('click', () => this.toggleUnit());

    // History tag clicks (delegated)
    UI.els.searchHistory.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove]');
      if (removeBtn) {
        e.stopPropagation();
        Storage.removeFromHistory(removeBtn.dataset.remove);
        UI.renderHistory();
        return;
      }
      const tag = e.target.closest('[data-city]');
      if (tag) this.fetchWeather(tag.dataset.city);
    });

    // Enter key on input
    UI.els.searchInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.handleSearch();
    });
  },

  // Debounced keydown for live search (optional UX enhancement)
  debouncedKeydown: Utils.debounce(function (e) {
    // Only auto-search if input has 3+ chars and isn't Enter (Enter handled separately)
    if (e.key !== 'Enter' && UI.els.searchInput.value.trim().length >= 3) {
      App.handleSearch(true); // silent = true (no history add on debounce)
    }
  }, CONFIG.DEBOUNCE_DELAY),

  handleSearch(silent = false) {
    const city = UI.els.searchInput.value.trim();
    if (!city) return;
    this.fetchWeather(city, silent);
  },

  async handleLocation() {
    if (!navigator.geolocation) {
      UI.showError('Geolocation is not supported by your browser.');
      return;
    }
    UI.showLoader();
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const data = await API.getByCoords(latitude, longitude);
          this.currentData = data;
          this.lastQuery = `coords:${latitude},${longitude}`;
          this.renderAll(data);
          Storage.addToHistory(data.current.name);
          UI.renderHistory();
        } catch (err) {
          UI.hideLoader();
          UI.showError(err.message || 'Failed to fetch weather for your location.');
        }
      },
      (err) => {
        UI.hideLoader();
        UI.showError('Location access denied. Please allow location access or search manually.');
      }
    );
  },

  async fetchWeather(city, silent = false) {
    // Avoid duplicate requests for the same city
    if (this.lastQuery === `city:${city.toLowerCase()}`) return;

    UI.showLoader();
    UI.hideError();

    try {
      const data = await API.getByCity(city);
      this.currentData = data;
      this.lastQuery = `city:${city.toLowerCase()}`;
      this.renderAll(data);

      if (!silent) {
        Storage.addToHistory(data.current.name); // use canonical name from API
        UI.renderHistory();
      }
    } catch (err) {
      UI.hideLoader();
      UI.showError(err.message || 'Something went wrong. Please try again.');
    }
  },

  renderAll(data) {
    UI.hideLoader();
    UI.renderCurrent(data.current, this.unit);
    UI.renderHourly(data.forecast, this.unit);
    UI.renderForecast(data.forecast, this.unit);
    UI.renderChart(data.forecast, this.unit);
    UI.showMain();
  },

  toggleTheme() {
    this.theme = this.theme === 'light' ? 'dark' : 'light';
    Storage.setTheme(this.theme);
    UI.applyTheme(this.theme);
  },

  toggleUnit() {
    this.unit = this.unit === 'C' ? 'F' : 'C';
    Storage.setUnit(this.unit);
    UI.applyUnit(this.unit);
    // Re-render with new unit if data is available
    if (this.currentData) this.renderAll(this.currentData);
  },
};

// ============================================================
// BOOT
// ============================================================
document.addEventListener('DOMContentLoaded', () => App.init());
