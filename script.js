// Global variables
let currentCoin = null;
let priceChart = null;
let portfolio = JSON.parse(localStorage.getItem('crypto-portfolio')) || [];

// API base URL
const API_BASE = '/api';

// DOM elements
const navLinks = document.querySelectorAll('.nav-link');
const sections = document.querySelectorAll('.section');
const coinSearch = document.getElementById('coin-search');
const searchBtn = document.getElementById('search-btn');
const coinDisplay = document.getElementById('coin-display');
const loadingOverlay = document.getElementById('loading-overlay');

// Initialize app
document.addEventListener('DOMContentLoaded', function() {
    initializeNavigation();
    loadGlobalMarketData();
    loadTrendingCoins();
    initializeEventListeners();
    updatePortfolioDisplay();
});

// Navigation
function initializeNavigation() {
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);
            showSection(targetId);
            
            // Update active nav link
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
        });
    });
}

function showSection(sectionId) {
    sections.forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(sectionId).classList.add('active');
}

// Event listeners
function initializeEventListeners() {
    // Search functionality
    searchBtn.addEventListener('click', searchCoin);
    coinSearch.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            searchCoin();
        }
    });

    // Analysis button
    document.getElementById('analyze-btn').addEventListener('click', analyzeCoin);

    // Portfolio buttons
    document.getElementById('add-portfolio-btn').addEventListener('click', () => {
        if (currentCoin) {
            showAddCoinModal(currentCoin);
        }
    });

    document.getElementById('add-coin-btn').addEventListener('click', () => {
        showAddCoinModal();
    });

    document.getElementById('analyze-portfolio-btn').addEventListener('click', analyzePortfolio);

    // Modal functionality
    initializeModal();
}

// Global market data
async function loadGlobalMarketData() {
    try {
        const response = await fetch(`${API_BASE}/market/global`);
        const result = await response.json();
        
        if (result.success) {
            const data = result.data.data;
            
            document.getElementById('global-market-cap').textContent = 
                formatCurrency(data.total_market_cap.usd);
            document.getElementById('global-volume').textContent = 
                formatCurrency(data.total_volume.usd);
            document.getElementById('btc-dominance').textContent = 
                `%${data.market_cap_percentage.btc.toFixed(1)}`;
        }
    } catch (error) {
        console.error('Global market data yüklenemedi:', error);
    }
}

// Trending coins
async function loadTrendingCoins() {
    try {
        const response = await fetch(`${API_BASE}/market/trending`);
        const result = await response.json();
        
        if (result.success) {
            displayTrendingCoins(result.data.coins);
        }
    } catch (error) {
        console.error('Trend veriler yüklenemedi:', error);
    }
}

function displayTrendingCoins(coins) {
    const trendingList = document.getElementById('trending-list');
    trendingList.innerHTML = '';
    
    coins.forEach(coinData => {
        const coin = coinData.item;
        const trendingItem = document.createElement('div');
        trendingItem.className = 'trending-item';
        trendingItem.innerHTML = `
            <h4>${coin.name} (${coin.symbol})</h4>
            <p>Sıralama: #${coin.market_cap_rank || 'N/A'}</p>
            <p>Fiyat: ${coin.price_btc ? (coin.price_btc * 1000000).toFixed(2) + ' sats' : 'N/A'}</p>
        `;
        
        trendingItem.addEventListener('click', () => {
            coinSearch.value = coin.id;
            searchCoin();
            showSection('dashboard');
            navLinks.forEach(l => l.classList.remove('active'));
            document.querySelector('a[href="#dashboard"]').classList.add('active');
        });
        
        trendingList.appendChild(trendingItem);
    });
}

// Coin search
async function searchCoin() {
    const coinId = coinSearch.value.trim().toLowerCase();
    if (!coinId) {
        alert('Lütfen bir coin adı girin');
        return;
    }

    showLoading(true);
    
    try {
        // Get coin price data
        const priceResponse = await fetch(`${API_BASE}/coins/${coinId}/price?vs_currency=usd`);
        const priceResult = await priceResponse.json();
        
        if (!priceResult.success) {
            throw new Error('Coin bulunamadı');
        }

        // Get chart data
        const chartResponse = await fetch(`${API_BASE}/coins/${coinId}/chart?vs_currency=usd&days=7`);
        const chartResult = await chartResponse.json();
        
        if (chartResult.success) {
            currentCoin = {
                id: coinId,
                data: priceResult.data[coinId],
                chartData: chartResult.data
            };
            
            displayCoinData(currentCoin);
        }
    } catch (error) {
        alert('Coin verisi alınamadı: ' + error.message);
    } finally {
        showLoading(false);
    }
}

function displayCoinData(coin) {
    const data = coin.data;
    
    // Update coin info
    document.getElementById('coin-name').textContent = coin.id.charAt(0).toUpperCase() + coin.id.slice(1);
    document.getElementById('coin-symbol').textContent = coin.id.toUpperCase();
    document.getElementById('coin-current-price').textContent = formatCurrency(data.usd);
    
    // Update change indicator
    const changeElement = document.getElementById('coin-change');
    const change = data.usd_24h_change || 0;
    changeElement.textContent = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
    changeElement.className = `change ${change >= 0 ? 'positive' : 'negative'}`;
    
    // Update details
    document.getElementById('coin-volume').textContent = formatCurrency(data.usd_24h_vol || 0);
    document.getElementById('coin-market-cap').textContent = formatCurrency(data.usd_market_cap || 0);
    
    // Show coin display
    coinDisplay.style.display = 'block';
    
    // Update chart
    updatePriceChart(coin.chartData);
}

function updatePriceChart(chartData) {
    const ctx = document.getElementById('price-chart').getContext('2d');
    
    if (priceChart) {
        priceChart.destroy();
    }
    
    const prices = chartData.prices.map(price => ({
        x: new Date(price[0]),
        y: price[1]
    }));
    
    priceChart = new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [{
                label: 'Fiyat (USD)',
                data: prices,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day'
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return '$' + value.toLocaleString();
                        }
                    }
                }
            }
        }
    });
}

// AI Analysis
async function analyzeCoin() {
    if (!currentCoin) {
        alert('Önce bir coin seçin');
        return;
    }

    const timeFrame = document.getElementById('time-frame').value;
    const analysisType = document.getElementById('analysis-type').value;
    
    showLoading(true);
    
    try {
        const response = await fetch(`${API_BASE}/coins/${currentCoin.id}/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                time_frame: timeFrame,
                analysis_type: analysisType
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            displayAnalysisResult(result.data);
            showSection('analysis');
            navLinks.forEach(l => l.classList.remove('active'));
            document.querySelector('a[href="#analysis"]').classList.add('active');
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        alert('Analiz yapılamadı: ' + error.message);
    } finally {
        showLoading(false);
    }
}

function displayAnalysisResult(data) {
    document.getElementById('analysis-content').textContent = data.analysis;
    document.getElementById('analysis-timestamp').textContent = 
        new Date(data.timestamp).toLocaleString('tr-TR');
    document.getElementById('analysis-result').style.display = 'block';
}

// Portfolio Management
function showAddCoinModal(coin = null) {
    const modal = document.getElementById('add-coin-modal');
    const coinIdInput = document.getElementById('modal-coin-id');
    
    if (coin) {
        coinIdInput.value = coin.id;
    } else {
        coinIdInput.value = '';
    }
    
    document.getElementById('modal-coin-amount').value = '';
    modal.style.display = 'block';
}

function initializeModal() {
    const modal = document.getElementById('add-coin-modal');
    const closeBtn = modal.querySelector('.close');
    const cancelBtn = document.getElementById('modal-cancel');
    const addBtn = document.getElementById('modal-add');
    
    closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });
    
    cancelBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });
    
    addBtn.addEventListener('click', addCoinToPortfolio);
    
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

function addCoinToPortfolio() {
    const coinId = document.getElementById('modal-coin-id').value.trim();
    const amount = parseFloat(document.getElementById('modal-coin-amount').value);
    
    if (!coinId || !amount || amount <= 0) {
        alert('Lütfen geçerli coin ID ve miktar girin');
        return;
    }
    
    // Check if coin already exists in portfolio
    const existingIndex = portfolio.findIndex(item => item.id === coinId);
    
    if (existingIndex >= 0) {
        portfolio[existingIndex].amount += amount;
    } else {
        portfolio.push({ id: coinId, amount: amount });
    }
    
    localStorage.setItem('crypto-portfolio', JSON.stringify(portfolio));
    updatePortfolioDisplay();
    document.getElementById('add-coin-modal').style.display = 'none';
}

function updatePortfolioDisplay() {
    const portfolioList = document.getElementById('portfolio-list');
    
    if (portfolio.length === 0) {
        portfolioList.innerHTML = `
            <div class="empty-portfolio">
                <i class="fas fa-wallet"></i>
                <p>Henüz portföyünüzde coin bulunmuyor</p>
                <p>Yukarıdaki "Coin Ekle" butonunu kullanarak başlayın</p>
            </div>
        `;
        return;
    }
    
    portfolioList.innerHTML = '';
    
    portfolio.forEach((item, index) => {
        const portfolioItem = document.createElement('div');
        portfolioItem.className = 'portfolio-item';
        portfolioItem.innerHTML = `
            <div>
                <strong>${item.id.toUpperCase()}</strong>
                <p>Miktar: ${item.amount}</p>
            </div>
            <button class="btn btn-secondary" onclick="removeCoinFromPortfolio(${index})">
                <i class="fas fa-trash"></i>
            </button>
        `;
        portfolioList.appendChild(portfolioItem);
    });
}

function removeCoinFromPortfolio(index) {
    portfolio.splice(index, 1);
    localStorage.setItem('crypto-portfolio', JSON.stringify(portfolio));
    updatePortfolioDisplay();
}

async function analyzePortfolio() {
    if (portfolio.length === 0) {
        alert('Portföyünüzde coin bulunmuyor');
        return;
    }
    
    showLoading(true);
    
    try {
        const response = await fetch(`${API_BASE}/portfolio/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                portfolio: portfolio
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            displayPortfolioAnalysis(result.data);
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        alert('Portföy analizi yapılamadı: ' + error.message);
    } finally {
        showLoading(false);
    }
}

function displayPortfolioAnalysis(data) {
    document.getElementById('portfolio-analysis-content').textContent = data.portfolio_analysis;
    document.getElementById('portfolio-analysis').style.display = 'block';
}

// Utility functions
function formatCurrency(amount) {
    if (amount >= 1e12) {
        return '$' + (amount / 1e12).toFixed(2) + 'T';
    } else if (amount >= 1e9) {
        return '$' + (amount / 1e9).toFixed(2) + 'B';
    } else if (amount >= 1e6) {
        return '$' + (amount / 1e6).toFixed(2) + 'M';
    } else if (amount >= 1e3) {
        return '$' + (amount / 1e3).toFixed(2) + 'K';
    } else {
        return '$' + amount.toLocaleString();
    }
}

function showLoading(show) {
    loadingOverlay.style.display = show ? 'block' : 'none';
}

// Auto-refresh global data every 5 minutes
setInterval(loadGlobalMarketData, 5 * 60 * 1000);

// Auto-refresh trending data every 10 minutes
setInterval(loadTrendingCoins, 10 * 60 * 1000);

