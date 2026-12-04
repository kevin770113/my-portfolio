// ==========================================
// 財務自由模擬模組 (Life Module - ES Module)
// 整合狀態管理、核心推算引擎與視覺化圖表
// ==========================================
import { showToast } from '../../core/ui.js';
import { eventBus } from '../../core/eventBus.js';
import { publishLifeUpdate } from '../../core/store.js';

// ==========================================
// 財務自由模擬 - 系統大腦 (UI & State Management)
// 負責資料同步、劇本切換、表單渲染與彈窗控制
// ==========================================

const LOCAL_STORAGE_KEY_V2 = 'life_financial_data_v2'; 

// 全域狀態宣告
let appData = { currentId: 'default', scenarios: [] };
let state = { assets: [], debts: [], preIncomes: [], preExpenses: [], postIncomes: [], postExpenses: [] };
let currentEqHTML = ""; 

// 工具函數
const deepCopy = (obj) => JSON.parse(JSON.stringify(obj));
const generateId = () => Math.random().toString(36).substr(2, 9);
const getNum = (id) => parseFloat(document.getElementById(id).value) || 0;
const fmt = (n) => Math.round(n).toLocaleString();



// ==========================================
// 系統初始化與資料同步
// ==========================================
function loadDataAndInitialize() {
    const v2Json = localStorage.getItem(LOCAL_STORAGE_KEY_V2);
    if(v2Json) {
        try {
            appData = JSON.parse(v2Json);
            if(!appData.scenarios || appData.scenarios.length === 0) throw new Error("無效的 V2 格式");
            
            appData.scenarios.forEach(sc => {
                if (!sc.data.coreInvest) {
                    sc.data.coreInvest = { principal: "", annualAdd: "", preGrowth: "6.0", preYield: "2.0", stopAtRetire: true, postGrowth: "2.0", postYield: "5.0" };
                }
                if (!sc.data.syncedFields) sc.data.syncedFields = {};
            });
        } catch(e) { console.error(e); initDefaultApp(); }
    } else {
        initDefaultApp(); 
    }
    if(!appData.scenarios.find(s => s.id === appData.currentId)) {
        appData.currentId = appData.scenarios[0].id;
    }
    applyScenarioToDOM(appData.currentId);
}

function initDefaultApp() {
    appData = {
        currentId: 'default',
        scenarios: [{
            id: 'default',
            name: '現狀維持 (預設)',
            data: {
                env: { inflation: "2.5", curAge: "30", retAge: "60", medical: "" },
                invest: { active: false },
                coreInvest: { principal: "500000", annualAdd: "120000", preGrowth: "6.0", preYield: "2.0", stopAtRetire: true, postGrowth: "2.0", postYield: "5.0" },
                loan: { value: "", principal: "", rate: "", years: "", growth: "3.0" },
                salary: { val: "", growth: "3.0" },
                state: {
                    assets: [{ id: 'cash_default', name: '現金/活存', val: '', rate: '0.5', locked: true, isSynced: false }],
                    debts: [], preIncomes: [], preExpenses: [], postIncomes: [], postExpenses: []
                },
                syncedFields: {}
            },
            results: {}
        }]
    };
}

function applyScenarioToDOM(id) {
    appData.currentId = id;
    const sc = appData.scenarios.find(s => s.id === id);
    document.getElementById('life-scenario-bar').innerText = `📂 目前劇本：${sc.name} ▾`;
    
    const d = sc.data;
    document.getElementById('env-inflation').value = d.env.inflation;
    document.getElementById('env-curAge').value = d.env.curAge;
    document.getElementById('env-retAge').value = d.env.retAge;
    document.getElementById('env-medical').value = d.env.medical;

    document.getElementById('invest-switch').checked = d.invest.active;
    if (d.invest.active) { 
        document.getElementById('invest-hint-on').style.display = 'block'; 
        document.getElementById('invest-hint-off').style.display = 'none'; 
    } else {
        document.getElementById('invest-hint-on').style.display = 'none'; 
        document.getElementById('invest-hint-off').style.display = 'block'; 
    }

    const ci = d.coreInvest || { principal: "", annualAdd: "", preGrowth: "6.0", preYield: "2.0", stopAtRetire: true, postGrowth: "2.0", postYield: "5.0" };
    document.getElementById('core-principal').value = ci.principal;
    document.getElementById('core-annual-add').value = ci.annualAdd;
    document.getElementById('core-pre-growth').value = ci.preGrowth;
    document.getElementById('core-pre-yield').value = ci.preYield;
    document.getElementById('core-stop-retire').checked = ci.stopAtRetire;
    document.getElementById('core-post-growth').value = ci.postGrowth;
    document.getElementById('core-post-yield').value = ci.postYield;

    document.getElementById('loan-value').value = d.loan.value;
    document.getElementById('loan-principal').value = d.loan.principal;
    document.getElementById('loan-rate').value = d.loan.rate;
    document.getElementById('loan-years').value = d.loan.years;
    document.getElementById('loan-growth').value = d.loan.growth;

    document.getElementById('sys-salary-val').value = d.salary.val;
    document.getElementById('sys-salary-growth').value = d.salary.growth;

    state.assets = deepCopy(d.state.assets || []);
    state.debts = deepCopy(d.state.debts || []);
    state.preIncomes = deepCopy(d.state.preIncomes || []);
    state.preExpenses = deepCopy(d.state.preExpenses || []);
    state.postIncomes = deepCopy(d.state.postIncomes || []);
    state.postExpenses = deepCopy(d.state.postExpenses || []);

    const syncableStaticFields = ['core-principal', 'core-pre-growth', 'core-pre-yield', 'core-annual-add', 'sys-salary-val', 'sys-salary-growth'];
    syncableStaticFields.forEach(fieldId => {
        const el = document.getElementById(fieldId);
        if(d.syncedFields && d.syncedFields[fieldId]) {
            el.classList.add('synced-field');
        } else {
            el.classList.remove('synced-field');
        }
    });

    reRenderAll();
    if(typeof calculate === 'function') calculate(); 
}

function saveCurrentScenario(resultsObj) {
    const sc = appData.scenarios.find(s => s.id === appData.currentId);
    if(!sc) return;
    
    sc.data = {
        env: { inflation: document.getElementById('env-inflation').value, curAge: document.getElementById('env-curAge').value, retAge: document.getElementById('env-retAge').value, medical: document.getElementById('env-medical').value },
        invest: { active: document.getElementById('invest-switch').checked },
        coreInvest: {
            principal: document.getElementById('core-principal').value,
            annualAdd: document.getElementById('core-annual-add').value,
            preGrowth: document.getElementById('core-pre-growth').value,
            preYield: document.getElementById('core-pre-yield').value,
            stopAtRetire: document.getElementById('core-stop-retire').checked,
            postGrowth: document.getElementById('core-post-growth').value,
            postYield: document.getElementById('core-post-yield').value
        },
        loan: { value: document.getElementById('loan-value').value, principal: document.getElementById('loan-principal').value, rate: document.getElementById('loan-rate').value, years: document.getElementById('loan-years').value, growth: document.getElementById('loan-growth').value },
        salary: { val: document.getElementById('sys-salary-val').value, growth: document.getElementById('sys-salary-growth').value },
        state: deepCopy(state),
        syncedFields: sc.data.syncedFields || {} 
    };
    
    if(resultsObj) sc.results = resultsObj;
    localStorage.setItem(LOCAL_STORAGE_KEY_V2, JSON.stringify(appData));
    publishLifeUpdate({ scenario: sc.name, results: sc.results });
}

function syncFromOtherPages() {
    let invData = JSON.parse(localStorage.getItem('sync_invest_data') || 'null');
    let accData = JSON.parse(localStorage.getItem('sync_account_data') || 'null');
    
    if(!invData && !accData) {
        showToast('尚未找到投資或記帳快照，請先至前兩頁匯入資料');
        return;
    }

    let sc = appData.scenarios.find(s => s.id === appData.currentId);
    if(!sc.data.syncedFields) sc.data.syncedFields = {};

    if(invData && invData.totalValue > 0) {
        document.getElementById('core-principal').value = Math.round(invData.totalValue);
        document.getElementById('core-pre-growth').value = (invData.cagr * 100).toFixed(1);
        document.getElementById('core-pre-yield').value = (invData.dividendYield * 100).toFixed(1);
        
        ['core-principal', 'core-pre-growth', 'core-pre-yield'].forEach(id => {
            document.getElementById(id).classList.add('synced-field');
            sc.data.syncedFields[id] = true;
        });
    }

    if(accData) {
        let cashAsset = state.assets.find(a => a.name === '現金/活存' || a.id === 'cash_default');
        if(!cashAsset) {
            cashAsset = { id: 'cash_default', name: '現金/活存', val: accData.latestBalance, rate: '0.5', locked: true, isSynced: true };
            state.assets.unshift(cashAsset);
        } else {
            cashAsset.val = accData.latestBalance;
            cashAsset.isSynced = true;
        }

        if(accData.avgSalary > 0) {
            document.getElementById('sys-salary-val').value = Math.round(accData.avgSalary);
            document.getElementById('sys-salary-val').classList.add('synced-field');
            sc.data.syncedFields['sys-salary-val'] = true;
        }

        if(accData.salaryGrowth !== undefined) {
            document.getElementById('sys-salary-growth').value = accData.salaryGrowth;
            document.getElementById('sys-salary-growth').classList.add('synced-field');
            sc.data.syncedFields['sys-salary-growth'] = true;
        }

        if(accData.avgExpense > 0) {
            let mainExp = state.preExpenses.find(e => e.isSynced || e.name.includes('生活費'));
            if(!mainExp) {
                state.preExpenses.push({ id: generateId(), name: '近1年平均生活費', val: accData.avgExpense, isSynced: true });
            } else {
                mainExp.val = accData.avgExpense;
                mainExp.name = '近1年平均生活費';
                mainExp.isSynced = true;
            }
        }

        if(accData.avgInvest > 0) {
            document.getElementById('core-annual-add').value = Math.round(accData.avgInvest * 12);
            document.getElementById('core-annual-add').classList.add('synced-field');
            sc.data.syncedFields['core-annual-add'] = true;
        }
    }

    reRenderAll();
    if(typeof calculate === 'function') calculate();
    showToast('✅ 已成功載入最新真實數據');
}

// ==========================================
// 彈窗與劇本管理邏輯
// ==========================================
let customPromptCallback = null;

function openCustomPrompt(title, defaultText, callback) {
    document.getElementById('cp-title').innerText = title;
    const inputEl = document.getElementById('cp-input');
    inputEl.value = defaultText;
    customPromptCallback = callback;
    document.getElementById('cp-modal').style.display = 'flex';
    setTimeout(() => inputEl.focus(), 100);
}

function closeCustomPrompt() { 
    document.getElementById('cp-modal').style.display = 'none'; 
    customPromptCallback = null; 
}

const metricDictionary = {
    'i1': { title: '🛡️ 緊急預備金安全度', desc: '衡量您的流動資金可以支撐幾個月的無收入生活。若突發失業或意外，這是您的第一道防線。', formula: '當年流動資金 ÷ 當年平均月支出', g: '大於 6 個月 (資金充裕)', y: '3 ~ 6 個月 (安全邊緣)', r: '小於 3 個月 (極度危險)' },
    'i2': { title: '💰 儲蓄與提領率', desc: '評估現金流健康度。退休前看「儲蓄率」，退休後看「本金提領率」。', formula: '退休前：(總收入 - 總支出) ÷ 總收入\n退休後：當年提領本金 ÷ 當年總資產', g: '退休前 > 20% ｜ 退休後 < 4%', y: '退休前 0~20% ｜ 退休後 4~8%', r: '退休前 透支 ｜ 退休後 > 8%' },
    'i3': { title: '⚖️ 負債壓力指數', desc: '每個月賺的錢，有多少比例一拿到就要還給銀行？用來衡量還款的窒息感。', formula: '當年總還款 (本+息) ÷ 當年總收入', g: '小於 20% (輕鬆無壓)', y: '20% ~ 40% (可控負債)', r: '大於 40% (高風險易斷頭)' },
    'i4': { title: '🏖️ 財務自由達成率', desc: '距離「不工作也能活下去」還有多遠？比起資產絕對值，覆蓋率更能反映真實自由度。', formula: '當年總被動配息 ÷ 當年總支出', g: '大於 100% (完全財務自由)', y: '30% ~ 100% (資產正在發揮作用)', r: '小於 30% (高度依賴勞力)' },
    'i5': { title: '💧 資產流動性風險', desc: '揪出「窮得只剩下房」的族群。如果身價千萬但全在不動產，生病時根本拿不出錢。', formula: '當年流動與投資資金 ÷ 當年總淨資產', g: '大於 30% (變現能力極佳)', y: '10% ~ 30% (一般水準)', r: '小於 10% (變現能力極差)' }
};

function showMetricModal(metricKey) {
    const data = metricDictionary[metricKey];
    if(!data) return;
    document.getElementById('metric-title').innerText = data.title;
    document.getElementById('metric-desc').innerText = data.desc;
    document.getElementById('metric-formula').innerText = data.formula;
    document.getElementById('m-g').innerText = data.g;
    document.getElementById('m-y').innerText = data.y;
    document.getElementById('m-r').innerText = data.r;
    document.getElementById('metric-modal').style.display = 'flex';
}

function closeMetricModal() { document.getElementById('metric-modal').style.display = 'none'; }

function closeScenarioModal() {
    document.getElementById('life-scen-sheet').classList.remove('show');
    setTimeout(() => document.getElementById('life-scen-overlay').style.display = 'none', 300);
}

function renderScenarioModal() {
    const list = document.getElementById('life-scen-list');
    list.innerHTML = '';
    appData.scenarios.forEach(sc => {
        const isAct = sc.id === appData.currentId;
        list.innerHTML += `
            <div class="scen-item">
                <div class="scen-name" onclick="${isAct ? '' : `applyScenarioToDOM('${sc.id}'); closeScenarioModal();`}" style="cursor:pointer;">
                    ${sc.name} ${isAct ? '<span style="color:var(--color-positive); font-size:12px; margin-left:5px;">✅ 使用中</span>' : ''}
                </div>
                <div class="scen-actions">
                    <button class="scen-btn" onclick="lifeRenameScenario('${sc.id}')">✏️</button>
                    <button class="scen-btn" onclick="lifeDeleteScenario('${sc.id}')">🗑️</button>
                </div>
            </div>
        `;
    });
}

function createNewScenario() {
    closeScenarioModal(); 
    const currentScen = appData.scenarios.find(s => s.id === appData.currentId);
    openCustomPrompt("請為新劇本命名", currentScen.name + " - 複製", (newName) => {
        if(!newName || newName.trim() === "") return;
        const newId = generateId();
        const newScen = { id: newId, name: newName.trim(), data: deepCopy(currentScen.data), results: deepCopy(currentScen.results || {}) };
        appData.scenarios.push(newScen);
        applyScenarioToDOM(newId);
    });
}

function renameScenario(id) {
    closeScenarioModal();
    const sc = appData.scenarios.find(s => s.id === id);
    openCustomPrompt("重新命名劇本", sc.name, (newName) => {
        if(newName && newName.trim() !== "") {
            sc.name = newName.trim();
            saveCurrentScenario(); 
            if(typeof renderComparisonTable === 'function') renderComparisonTable();
            if(id === appData.currentId) { document.getElementById('life-scenario-bar').innerText = `📂 目前劇本：${sc.name} ▾`; }
        }
    });
}

function deleteScenario(id) {
    if(appData.scenarios.length <= 1) { alert("最後一個防線！至少需要保留一個劇本。"); return; }
    if(confirm("確定要刪除這個劇本嗎？(此動作無法復原)")) {
        appData.scenarios = appData.scenarios.filter(s => s.id !== id);
        if(appData.currentId === id) { applyScenarioToDOM(appData.scenarios[0].id); } 
        else { 
            saveCurrentScenario(); 
            renderScenarioModal(); 
            if(typeof renderComparisonTable === 'function') renderComparisonTable(); 
        }
    }
}

function showHmTooltip(el) {
    const tooltipContent = document.getElementById('tooltip-content');
    const tooltipOverlay = document.getElementById('tooltip-overlay');
    tooltipContent.innerText = el.getAttribute('data-tip');
    tooltipOverlay.style.display = 'flex';
}

// ==========================================
// 表單列表渲染與事件綁定
// ==========================================
function renderList(containerId, dataArray, stateKey, hasRate) {
    const container = document.getElementById(containerId);
    container.innerHTML = ''; 
    dataArray.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'list-row';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.placeholder = '項目名稱';
        nameInput.style.flex = hasRate ? '1.8' : '2.5';
        nameInput.value = item.name;
        if (item.locked) { nameInput.readOnly = true; nameInput.style.backgroundColor = '#eee'; nameInput.style.color = '#888'; }
        if (item.isSynced) nameInput.classList.add('synced-field');
        nameInput.addEventListener('input', (e) => updateState(stateKey, index, 'name', e.target.value));
        row.appendChild(nameInput);

        const valInput = document.createElement('input');
        valInput.type = 'number';
        valInput.placeholder = '金額';
        valInput.style.flex = '1';
        valInput.value = item.val;
        if (item.isSynced) valInput.classList.add('synced-field');
        valInput.addEventListener('input', (e) => updateState(stateKey, index, 'val', e.target.value));
        row.appendChild(valInput);

        if (hasRate) {
            const rateInput = document.createElement('input');
            rateInput.type = 'number';
            rateInput.placeholder = '%';
            rateInput.style.flex = '0.8';
            rateInput.value = item.rate;
            if (item.isSynced) rateInput.classList.add('synced-field');
            rateInput.addEventListener('input', (e) => updateState(stateKey, index, 'rate', e.target.value));
            row.appendChild(rateInput);
        }

        const removeBtn = document.createElement('button');
        removeBtn.className = 'btn-remove';
        if (item.locked) { removeBtn.innerText = '🔒'; removeBtn.disabled = true; removeBtn.style.opacity = '0.3'; } 
        else { removeBtn.innerText = '×'; removeBtn.onclick = () => removeItem(stateKey, index); }
        row.appendChild(removeBtn);
        container.appendChild(row);
    });
}

function updateState(stateKey, index, field, value) { 
    state[stateKey][index][field] = value; 
    if(state[stateKey][index].isSynced) {
        state[stateKey][index].isSynced = false;
        reRenderAll();
    }
    if(typeof calculate === 'function') calculate(); 
}

function addItem(stateKey) { state[stateKey].push({ id: generateId(), name: '', val: '', rate: '', isSynced: false }); reRenderAll(); if(typeof calculate === 'function') calculate(); }
function removeItem(stateKey, index) { state[stateKey].splice(index, 1); reRenderAll(); if(typeof calculate === 'function') calculate(); }

function reRenderAll() {
    renderList('asset-list', state.assets, 'assets', true);
    renderList('debt-list', state.debts, 'debts', true);
    renderList('pre-income-list', state.preIncomes, 'preIncomes', false);
    renderList('pre-expense-list', state.preExpenses, 'preExpenses', false);
    renderList('post-income-list', state.postIncomes, 'postIncomes', false);
    renderList('post-expense-list', state.postExpenses, 'postExpenses', false);
}

// ==========================================
// 綁定 DOM 事件 (DOMContentLoaded)
// ==========================================


// ==========================================
// 財務自由模擬 - 視覺渲染引擎 (Charts & Reports)
// 負責 Chart.js 繪製、熱力圖生成、橫向比較表渲染
// ==========================================

let assetChartInstance = null;

// ==========================================
// 1. 渲染生涯健康熱力圖 (Heatmap)
// ==========================================
function renderHeatmap(data) {
    const tbody = document.getElementById('heatmap-body');
    let html = '';
    data.forEach(d => {
        html += `
        <tr>
            <td class="hm-age">${d.age}</td>
            <td><span class="hm-cell ${d.i1_c}" onclick="showHmTooltip(this)" data-tip="${d.i1_t}"></span></td>
            <td><span class="hm-cell ${d.i2_c}" onclick="showHmTooltip(this)" data-tip="${d.i2_t}"></span></td>
            <td><span class="hm-cell ${d.i3_c}" onclick="showHmTooltip(this)" data-tip="${d.i3_t}"></span></td>
            <td><span class="hm-cell ${d.i4_c}" onclick="showHmTooltip(this)" data-tip="${d.i4_t}"></span></td>
            <td><span class="hm-cell ${d.i5_c}" onclick="showHmTooltip(this)" data-tip="${d.i5_t}"></span></td>
        </tr>`;
    });
    tbody.innerHTML = html;
}

// ==========================================
// 2. 渲染劇本橫向比較表 (Comparison Table)
// ==========================================
function renderComparisonTable() {
    const tbody = document.getElementById('comp-table');
    let html = `
        <tr>
            <th>劇本名稱</th>
            <th>月現金流</th>
            <th>耗盡年紀</th>
            <th>退休時總身價</th>
            <th>80歲流動資金</th>
            <th>80歲總身價</th>
        </tr>
    `;
    appData.scenarios.forEach(sc => {
        const r = sc.results || {};
        const cf = r.cashFlow || 0;
        const cfStr = (cf > 0 ? '+' : '') + fmt(cf);
        const dep = r.depletionAge ? r.depletionAge + ' 歲' : '♾️ 永續';
        const ret = r.retireNW !== undefined ? '$' + fmt(r.retireNW) : '-';
        const a80Liq = r.a80Liquid !== undefined ? '$' + fmt(r.a80Liquid) : '-';
        const a80 = r.a80NW !== undefined ? '$' + fmt(r.a80NW) : '-';
        
        const isActive = sc.id === appData.currentId;
        const rowStyle = isActive ? 'background-color: rgba(0, 86, 179, 0.05); font-weight: bold;' : '';
        
        html += `
            <tr style="${rowStyle}">
                <td style="text-align:left;">${sc.name} ${isActive ? '<span style="font-size:10px;">(目前)</span>' : ''}</td>
                <td style="color: ${cf>=0 ? 'var(--color-positive)' : 'var(--color-negative)'}">${cfStr}</td>
                <td style="color: ${r.depletionAge ? 'var(--color-negative)' : 'var(--color-positive)'}">${dep}</td>
                <td>${ret}</td>
                <td style="color: inherit">${a80Liq}</td>
                <td style="color: inherit">${a80}</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

// ==========================================
// 3. 繪製資產壽命預測長條圖 (Chart.js)
// ==========================================
function updateChart(chartData) {
    if (typeof window.Chart === 'undefined') return;
    const canvas = document.getElementById('assetChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    // 如果圖表已經存在，先銷毀避免重疊
    if (assetChartInstance) {
        assetChartInstance.destroy();
    }

    const labels = chartData.map(d => d.age);
    const liquidData = chartData.map(d => d.liquid);
    const equityData = chartData.map(d => d.equity);

    assetChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                { 
                    label: '流動資金與投資', 
                    data: liquidData, 
                    backgroundColor: 'rgba(32, 201, 151, 0.8)', 
                    stack: 'Stack 0' 
                },
                { 
                    label: '房產淨值', 
                    data: equityData, 
                    backgroundColor: 'rgba(245, 166, 35, 0.8)', 
                    stack: 'Stack 0' 
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { 
                    stacked: true, 
                    grid: { display: false } 
                },
                y: { 
                    stacked: true, 
                    min: 0, 
                    ticks: { 
                        callback: function(value) { 
                            if (value >= 10000) return (value / 10000) + '萬'; 
                            return value; 
                        } 
                    } 
                }
            },
            plugins: {
                legend: { 
                    position: 'bottom', 
                    labels: { boxWidth: 12, font: { size: 11 } } 
                },
                tooltip: { 
                    mode: 'index', 
                    intersect: false, 
                    callbacks: { 
                        label: function(context) { 
                            let label = context.dataset.label || ''; 
                            if (label) { label += ': '; } 
                            if (context.parsed.y !== null) { 
                                label += '$' + Math.round(context.parsed.y).toLocaleString(); 
                            } 
                            return label; 
                        } 
                    } 
                }
            }
        }
    });
}


// ==========================================
// 財務自由模擬 - 核心運算左腦 (Math Core)
// 負責 30 年以上的現金流、通膨、投資複利迴圈推算
// ==========================================

function calculate() {
    // 1. 取得環境與投資參數
    const inflation = getNum('env-inflation') / 100;
    const curAge = parseInt(document.getElementById('env-curAge').value) || 30;
    const retAge = parseInt(document.getElementById('env-retAge').value) || 60;
    const medical = Math.abs(getNum('env-medical')); // 防呆
    const surplusToInvest = document.getElementById('invest-switch').checked;

    let corePrincipal = getNum('core-principal');
    const coreAnnualAdd = getNum('core-annual-add');
    const corePreGrowth = getNum('core-pre-growth') / 100;
    const corePreYield = getNum('core-pre-yield') / 100;
    const stopAtRetire = document.getElementById('core-stop-retire').checked;
    const corePostGrowth = getNum('core-post-growth') / 100;
    const corePostYield = getNum('core-post-yield') / 100;

    const baseMonthlyAdd = coreAnnualAdd / 12;
    
    document.getElementById('sys-core-inv-pre').value = Math.round(baseMonthlyAdd);
    document.getElementById('sys-core-inv-post').value = stopAtRetire ? 0 : Math.round(baseMonthlyAdd);

    // 2. 取得與整理資產負債表 (強制絕對值，防止負數記帳匯入導致倒扣)
    let currentAssets = state.assets.map(a => ({ 
        val: Math.abs(parseFloat(a.val) || 0), 
        rate: (parseFloat(a.rate) || 0) / 100 
    }));
    let defaultCashRate = currentAssets.length > 0 ? currentAssets[0].rate : 0.005;
    
    let debtTotal = 0, debtWeightedRate = 0;
    state.debts.forEach(d => {
        const v = Math.abs(parseFloat(d.val) || 0); 
        const r = (parseFloat(d.rate) || 0) / 100;
        debtTotal += v;
        debtWeightedRate += v * r;
    });
    const debtAvgRate = debtTotal > 0 ? (debtWeightedRate / debtTotal) : 0.03;
    const monthlyInterest = debtTotal * (debtAvgRate / 12);

    // 3. 取得收支表 (全數加上 Math.abs 防呆)
    const baseSalary = Math.abs(getNum('sys-salary-val'));
    const salaryGrowth = getNum('sys-salary-growth') / 100;
    const otherIncTotal = state.preIncomes.reduce((s, i) => s + Math.abs(parseFloat(i.val)||0), 0);
    
    const expTotal = state.preExpenses.reduce((s, i) => s + Math.abs(parseFloat(i.val)||0), 0);
    const retIncTotal = state.postIncomes.reduce((s, i) => s + Math.abs(parseFloat(i.val)||0), 0);
    
    const hasRetInput = state.postExpenses.some(i => i.val !== '');
    const retExpTotalRaw = state.postExpenses.reduce((s, i) => s + Math.abs(parseFloat(i.val)||0), 0);
    const simBaseRetExp = (retExpTotalRaw === 0 && !hasRetInput) ? expTotal : retExpTotalRaw;

    // 4. 房貸計算
    const houseValue = getNum('loan-value');
    const loanPrincipal = getNum('loan-principal');
    const loanRateYear = getNum('loan-rate');
    const loanYears = getNum('loan-years');
    const houseGrowth = getNum('loan-growth') / 100;

    let monthlyLoanPay = 0;
    let loanPayoffAge = null;
    if (loanPrincipal > 0 && loanYears > 0) {
        if (loanRateYear > 0) {
            const r = loanRateYear / 100 / 12;
            const n = loanYears * 12;
            monthlyLoanPay = loanPrincipal * ((r * Math.pow(1+r, n)) / (Math.pow(1+r, n) - 1));
        } else {
            monthlyLoanPay = loanPrincipal / (loanYears * 12);
        }
        loanPayoffAge = curAge + loanYears;
    }

    document.getElementById('disp-loan-pay').innerText = "$" + fmt(monthlyLoanPay);
    document.getElementById('sys-loan-pre').value = Math.round(monthlyLoanPay);
    const postLoanPay = (loanPayoffAge && retAge < loanPayoffAge) ? monthlyLoanPay : 0;
    document.getElementById('sys-loan-post').value = Math.round(postLoanPay);

    // 5. 當前 (Year 0) 的現金流速算
    let monthlyOtherPassive = currentAssets.reduce((s, a) => s + (a.val * (a.rate/12)), 0);
    let coreInitYield = corePrincipal * (corePreYield / 12);
    let totalPassive = monthlyOtherPassive + coreInitYield;
    
    const totalPreIncome = baseSalary + otherIncTotal + totalPassive;
    const totalPreExpense = expTotal + monthlyInterest + monthlyLoanPay + baseMonthlyAdd;
    const cashFlow = totalPreIncome - totalPreExpense;
    
    const liquidNetWorth = Math.max(0, currentAssets.reduce((s,a)=>s+a.val, 0) + corePrincipal - debtTotal);

    currentEqHTML = `
        <div class="eq-row"><span>總收入</span><span>$${fmt(totalPreIncome)}</span></div>
        <div class="eq-row eq-sub"><span>• 工作薪資</span><span>$${fmt(baseSalary)}</span></div>
        <div class="eq-row eq-sub"><span>• 其他主動收入</span><span>$${fmt(otherIncTotal)}</span></div>
        <div class="eq-row eq-sub"><span>• 其他資產配息</span><span>$${fmt(monthlyOtherPassive)}</span></div>
        <div class="eq-row eq-sub" style="color:#F5A623;"><span>• 核心投資配息</span><span>$${fmt(coreInitYield)}</span></div>
        <div style="height:10px;"></div>
        <div class="eq-row"><span>總支出</span><span>$${fmt(totalPreExpense)}</span></div>
        <div class="eq-row eq-sub neg"><span>• 生活支出</span><span>$${fmt(expTotal)}</span></div>
        <div class="eq-row eq-sub neg"><span>• 房貸月付款</span><span>$${fmt(monthlyLoanPay)}</span></div>
        <div class="eq-row eq-sub neg"><span>• 負債月息</span><span>$${fmt(monthlyInterest)}</span></div>
        <div class="eq-row eq-sub neg" style="color:var(--color-primary);"><span>• 預定投資扣款</span><span>$${fmt(baseMonthlyAdd)}</span></div>
        <div style="border-top:1px dashed rgba(255,255,255,0.3); margin:10px 0;"></div>
        <div class="eq-row" style="font-weight:bold; font-size:16px;"><span>淨現金流 (結餘)</span><span style="color: ${cashFlow >= 0 ? '#A8E6CF' : '#FFD3B6'}">${cashFlow > 0 ? '+' : ''}$${fmt(cashFlow)}</span></div>
    `;

    // ==============================================================
    // 6. 核心迴圈：模擬未來 30~70 年的逐月資產變化 (修復暴增 Bug)
    // ==============================================================
    let simNewMoney = 0; 
    let coreInvestBal = corePrincipal; 
    
    let depletionAge = null;
    let crossOverAge = null; 
    let permanentStop = false;
    let stopAge = null;
    
    let vals = { retire: 0, a70: 0, a80: 0, a90: 0, a80Liquid: 0 }; 
    let simHouseVal = houseValue;
    let simLoanBal = loanPrincipal;
    let chartData = [];
    let heatmapData = [];

    for (let age = curAge; age <= 100; age++) {
        
        if (depletionAge !== null) {
            if (age === retAge) vals.retire = 0;
            if (age === 70) vals.a70 = 0;
            if (age === 80) { vals.a80 = 0; vals.a80Liquid = 0; }
            if (age === 90) vals.a90 = 0;
            
            chartData.push({ age: age, liquid: 0, equity: 0 });
            heatmapData.push({
                age,
                i1_c: 'c-r', i1_t: `【${age}歲】資金已耗盡`,
                i2_c: 'c-r', i2_t: `【${age}歲】資金已耗盡`,
                i3_c: 'c-r', i3_t: `【${age}歲】資金已耗盡`,
                i4_c: 'c-r', i4_t: `【${age}歲】資金已耗盡`,
                i5_c: 'c-r', i5_t: `【${age}歲】資金已耗盡`
            });
            continue; 
        }

        let factor = Math.pow(1 + inflation, age - curAge);
        const hasLoan = loanPayoffAge ? (age < loanPayoffAge) : false;
        let currentSalary = baseSalary * Math.pow(1 + salaryGrowth, age - curAge);

        let isPre = age < retAge;
        let c_growth = isPre ? corePreGrowth : corePostGrowth;
        let c_yield = isPre ? corePreYield : corePostYield;
        let c_targetAdd = (isPre || !stopAtRetire) ? baseMonthlyAdd : 0;

        let yearIn = 0, yearOut = 0, yearDebtPay = 0, yearPassive = 0, yearWithdrawal = 0;

        // 跑 12 個月
        for (let m = 0; m < 12; m++) {
            // 房產增值與房貸扣款
            simHouseVal += simHouseVal * (houseGrowth / 12);
            if (hasLoan && simLoanBal > 0) {
                let loanInt = simLoanBal * (loanRateYear / 100 / 12);
                let loanPrin = monthlyLoanPay - loanInt;
                simLoanBal -= loanPrin;
                if(simLoanBal < 0) simLoanBal = 0;
            }

            let debtInt = debtTotal * (debtAvgRate / 12);
            let currentLoanPay = hasLoan ? monthlyLoanPay : 0;
            let monthIn = 0, monthOut = 0;

            if (isPre) {
                monthIn = currentSalary + (otherIncTotal * factor);
                monthOut = (expTotal * factor) + debtInt + currentLoanPay;
            } else {
                monthIn = retIncTotal; 
                monthOut = (simBaseRetExp * factor) + (medical * factor) + debtInt + currentLoanPay;
            }

            // 配息計算
            let monthOtherPassive = currentAssets.reduce((s, a) => s + (a.val * (a.rate / 12)), 0);
            let monthCoreYield = coreInvestBal * (c_yield / 12);
            let totalMonthYield = monthOtherPassive + monthCoreYield;

            yearIn += monthIn; 
            yearOut += monthOut; 
            yearDebtPay += (debtInt + currentLoanPay); 
            yearPassive += totalMonthYield;

            // 結算淨現金流
            let netBeforeInvest = monthIn + totalMonthYield - monthOut;
            if (!permanentStop && netBeforeInvest < c_targetAdd) {
                permanentStop = true;
                stopAge = age;
            }

            let actualAdd = permanentStop ? 0 : c_targetAdd;
            let netCash = netBeforeInvest - actualAdd;
            
            coreInvestBal += actualAdd; 

            // 結餘處置
            if (netCash >= 0) {
                // 如果有剩錢，根據設定決定要去「核心投資」還是「留現金」
                if (surplusToInvest) coreInvestBal += netCash; 
                else simNewMoney += netCash; 
            } else {
                // 如果缺錢，開始依序抽乾資金池
                let deficit = Math.abs(netCash);
                yearWithdrawal += deficit;

                if (simNewMoney >= deficit) { simNewMoney -= deficit; deficit = 0; }
                else { deficit -= simNewMoney; simNewMoney = 0; }

                if (deficit > 0) {
                    for (let i = 0; i < currentAssets.length; i++) {
                        if (currentAssets[i].val >= deficit) { currentAssets[i].val -= deficit; deficit = 0; break; }
                        else { deficit -= currentAssets[i].val; currentAssets[i].val = 0; }
                    }
                }
                
                if (deficit > 0) {
                    if (coreInvestBal >= deficit) { coreInvestBal -= deficit; deficit = 0; }
                    else { deficit -= coreInvestBal; coreInvestBal = 0; }
                }

                // 若三大池全空，宣告破產
                if (deficit > 0) {
                    depletionAge = age;
                    break; 
                }
            }

            // 【重大 Bug 修復】：移除其他資產本金的無限膨脹 (Double Counting)
            // 原本的寫法會讓配息既成為 netCash 又放大本金，導致資產指數級暴增。
            
            // 核心投資依然要計算「純資本利得 (不發現金的部分)」
            coreInvestBal += coreInvestBal * (c_growth / 12);
            
            // 現金水庫微薄利息
            if (simNewMoney > 0) simNewMoney += simNewMoney * (defaultCashRate / 12); 
        }

        // 年度結算與圖表資料準備
        let endLiquid = 0, endEquity = 0, endTotalNW = 0;

        if (depletionAge !== null) {
            endLiquid = 0;
            endEquity = 0;
            endTotalNW = 0;
        } else {
            if (crossOverAge === null && cashFlow > 0 && (yearOut > yearIn + yearPassive)) { crossOverAge = age; }
            endLiquid = Math.max(0, currentAssets.reduce((s,a)=>s+a.val, 0) + simNewMoney + coreInvestBal - debtTotal);
            endEquity = Math.max(0, simHouseVal - simLoanBal);
            endTotalNW = endLiquid + endEquity;
        }

        if (age === retAge) vals.retire = endTotalNW;
        if (age === 70) vals.a70 = endTotalNW;
        if (age === 80) { vals.a80 = endTotalNW; vals.a80Liquid = endLiquid; }
        if (age === 90) vals.a90 = endTotalNW;

        chartData.push({ age: age, liquid: endLiquid, equity: endEquity });

        if (depletionAge !== null) {
            heatmapData.push({
                age,
                i1_c: 'c-r', i1_t: `【${age}歲】資金已耗盡`,
                i2_c: 'c-r', i2_t: `【${age}歲】資金已耗盡`,
                i3_c: 'c-r', i3_t: `【${age}歲】資金已耗盡`,
                i4_c: 'c-r', i4_t: `【${age}歲】資金已耗盡`,
                i5_c: 'c-r', i5_t: `【${age}歲】資金已耗盡`
            });
            continue;
        }

        let avgMonthOut = yearOut / 12;
        let emRatio = avgMonthOut > 0 ? (endLiquid / avgMonthOut) : 999;
        let i1_c = emRatio > 6 ? 'c-g' : (emRatio >= 3 ? 'c-y' : 'c-r');
        let i1_t = `【${age}歲】緊急預備金：${emRatio>99 ? '>99' : Math.max(0, emRatio).toFixed(1)} 個月`;

        let i2_c, i2_t;
        if (age < retAge) {
            let totalYIn = yearIn + yearPassive;
            let saveRate = totalYIn > 0 ? ((totalYIn - yearOut) / totalYIn) * 100 : -100;
            i2_c = saveRate > 20 ? 'c-g' : (saveRate >= 0 ? 'c-y' : 'c-r');
            i2_t = `【${age}歲】儲蓄率：${saveRate.toFixed(1)}%`;
        } else {
            let wRate = endTotalNW > 0 ? (yearWithdrawal / endTotalNW) * 100 : 100;
            if (yearWithdrawal === 0) wRate = 0;
            if (endTotalNW <= 0) wRate = 100;
            i2_c = wRate < 4 ? 'c-g' : (wRate <= 8 ? 'c-y' : 'c-r');
            i2_t = `【${age}歲】提領率：${wRate.toFixed(1)}%`;
        }

        let debtRate = yearIn > 0 ? (yearDebtPay / yearIn) * 100 : (yearDebtPay > 0 ? 100 : 0);
        let i3_c = debtRate < 20 ? 'c-g' : (debtRate <= 40 ? 'c-y' : 'c-r');
        let i3_t = `【${age}歲】負債壓力：${debtRate.toFixed(1)}%`;

        let fiRate = yearOut > 0 ? (yearPassive / yearOut) * 100 : 100;
        let i4_c = fiRate >= 100 ? 'c-g' : (fiRate >= 30 ? 'c-y' : 'c-r');
        let i4_t = `【${age}歲】自由度：${fiRate.toFixed(1)}%`;

        let liqRate = endTotalNW > 0 ? (endLiquid / endTotalNW) * 100 : 0;
        if(endLiquid <= 0) liqRate = 0;
        let i5_c = liqRate > 30 ? 'c-g' : (liqRate >= 10 ? 'c-y' : 'c-r');
        let i5_t = `【${age}歲】流動資產佔比：${liqRate.toFixed(1)}%`;

        heatmapData.push({ age, i1_c, i1_t, i2_c, i2_t, i3_c, i3_t, i4_c, i4_t, i5_c, i5_t });
    }

    // 7. 更新畫面顯示數值
    document.getElementById('disp-liquid').innerText = fmt(liquidNetWorth);
    const cfEl = document.getElementById('disp-cashflow');
    cfEl.innerText = (cashFlow > 0 ? '+' : '') + fmt(cashFlow);
    cfEl.className = 'summary-val ' + (cashFlow >= 0 ? 'positive' : 'negative');
    const depEl = document.getElementById('disp-depletion');
    if (depletionAge) {
        depEl.innerText = depletionAge + ' 歲';
        depEl.className = 'summary-val negative';
    } else {
        depEl.innerText = '♾️ 永續';
        depEl.className = 'summary-val positive';
    }

    document.getElementById('r-pre-inc').innerText = "$" + fmt(totalPreIncome);
    document.getElementById('r-pre-exp').innerText = "$" + fmt(totalPreExpense);
    
    const totalPostIncome = retIncTotal + totalPassive; 
    const totalPostExpense = simBaseRetExp + medical + monthlyInterest + (stopAtRetire ? 0 : baseMonthlyAdd);
    document.getElementById('r-post-inc').innerText = "$" + fmt(totalPostIncome);
    document.getElementById('r-post-exp').innerText = "$" + fmt(totalPostExpense);

    document.getElementById('ms-retire').innerText = "$" + fmt(vals.retire);
    document.getElementById('ms-70').innerText = "$" + fmt(vals.a70);
    document.getElementById('ms-80').innerText = "$" + fmt(vals.a80);
    document.getElementById('ms-90').innerText = "$" + fmt(vals.a90);

    const alertBox = document.getElementById('dynamic-alert');
    let alertMsg = "";
    if (permanentStop && stopAge !== null && stopAge < retAge) {
        alertMsg += `⚠️ <b>智慧停扣啟動：</b> 由於通膨吞噬或支出過高，系統偵測您在 <b>${stopAge} 歲</b> 時已無力負擔預定投資計畫。系統已觸發【永久停扣】以保全現金。<br><br>`;
    }
    if (cashFlow > 0 && depletionAge !== null && crossOverAge) {
        alertMsg += `⚠️ <b>通膨危機洞察：</b> 物價將逐漸吞噬目前的結餘，預計在 <b>${crossOverAge} 歲</b> 時發生「收支死亡交叉」(支出大於收入)，並在 <b>${depletionAge} 歲</b> 面臨資金耗盡。`;
    }

    if (alertMsg !== "") {
        document.getElementById('alert-text').innerHTML = alertMsg;
        alertBox.style.display = 'block';
    } else {
        alertBox.style.display = 'none';
    }

    // 8. 呼叫外部渲染模組
    if(typeof renderHeatmap === 'function') renderHeatmap(heatmapData);

    const resultsObj = { cashFlow, depletionAge, retireNW: vals.retire, a80NW: vals.a80, a80Liquid: vals.a80Liquid };
    if(typeof saveCurrentScenario === 'function') saveCurrentScenario(resultsObj); 
    if(typeof updateChart === 'function') updateChart(chartData);
    if(typeof renderComparisonTable === 'function') renderComparisonTable();
}


function markSyncBadge(hasFresh) {
    const btn = document.getElementById('btn-life-sync-top');
    const inlineBtn = document.getElementById('btn-life-sync-inline');
    if (btn) btn.classList.toggle('has-fresh', hasFresh);
    if (inlineBtn) inlineBtn.classList.toggle('has-fresh', hasFresh);
}

export const lifeController = {
    onMount() {
        // 綁定 Life 專屬全域處理器 (加前綴避免與投資模組衝突)
        window.lifeSyncFromOtherPages = () => { syncFromOtherPages(); markSyncBadge(false); };
        window.lifeCreateNewScenario = createNewScenario;
        window.lifeRenameScenario = renameScenario;
        window.lifeDeleteScenario = deleteScenario;
        window.lifeApplyScenario = (id) => { applyScenarioToDOM(id); closeScenarioModal(); };
        window.lifeUpdateState = updateState;
        window.lifeRemoveItem = removeItem;
        window.showMetricModal = showMetricModal;
        window.closeMetricModal = closeMetricModal;
        window.closeCustomPrompt = closeCustomPrompt;
        window.showHmTooltip = showHmTooltip;

        // 監聽跨模組即時更新事件
        eventBus.on('invest:updated', () => markSyncBadge(true));
        eventBus.on('accounting:updated', () => markSyncBadge(true));

        
    
    // 綁定彈窗確認按鈕
    document.getElementById('cp-btn-confirm').addEventListener('click', () => {
        const val = document.getElementById('cp-input').value;
        if(customPromptCallback) customPromptCallback(val);
        closeCustomPrompt();
    });
    document.getElementById('cp-modal').addEventListener('click', closeCustomPrompt);
    document.querySelectorAll('#view-life .cp-box').forEach(el => el.addEventListener('click', e => e.stopPropagation()));
    document.getElementById('metric-modal').addEventListener('click', closeMetricModal);

    // 綁定劇本選單
    const scenOverlay = document.getElementById('life-scen-overlay');
    const scenSheet = document.getElementById('life-scen-sheet');
    document.getElementById('life-scenario-bar').addEventListener('click', () => {
        renderScenarioModal();
        scenOverlay.style.display = 'flex';
        setTimeout(() => scenSheet.classList.add('show'), 10);
    });
    scenOverlay.addEventListener('click', closeScenarioModal);

    // 綁定底部導覽 Tabs
    const navBtns = document.querySelectorAll('#view-life .life-subtab-btn');
    const tabContents = document.querySelectorAll('#view-life .tab-content');
    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            navBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.getAttribute('data-target')).classList.add('active');
            if (btn.getAttribute('data-target') === 'tab-report' && assetChartInstance) { requestAnimationFrame(() => assetChartInstance.resize()); }
        });
    });

    // 綁定結餘分配 Switch
    document.getElementById('invest-switch').addEventListener('change', (e) => {
        if (e.target.checked) { 
            document.getElementById('invest-hint-on').style.display = 'block'; 
            document.getElementById('invest-hint-off').style.display = 'none'; 
        } else {
            document.getElementById('invest-hint-on').style.display = 'none'; 
            document.getElementById('invest-hint-off').style.display = 'block'; 
        }
        if(typeof calculate === 'function') calculate();
    });

    // 靜態欄位一碰就解除高亮
    const syncableStaticFields = ['core-principal', 'core-pre-growth', 'core-pre-yield', 'core-annual-add', 'sys-salary-val', 'sys-salary-growth'];
    syncableStaticFields.forEach(id => {
        document.getElementById(id).addEventListener('input', function() {
            this.classList.remove('synced-field');
            let sc = appData.scenarios.find(s => s.id === appData.currentId);
            if(sc && sc.data.syncedFields) sc.data.syncedFields[id] = false;
        });
    });

    // 綁定 Tooltips
    const tooltipIcons = document.querySelectorAll('#view-life .tooltip-icon');
    const tooltipOverlay = document.getElementById('tooltip-overlay');
    const tooltipContent = document.getElementById('tooltip-content');
    tooltipIcons.forEach(icon => {
        icon.addEventListener('click', (e) => {
            tooltipContent.innerText = e.target.getAttribute('data-tip');
            tooltipOverlay.style.display = 'flex';
        });
    });
    tooltipOverlay.addEventListener('click', () => tooltipOverlay.style.display = 'none');
    tooltipContent.addEventListener('click', (e) => e.stopPropagation());

    // 綁定現金流等式彈窗
    const eqOverlay = document.getElementById('eq-overlay');
    document.getElementById('btn-cashflow-eq').addEventListener('click', () => {
        document.getElementById('eq-details').innerHTML = currentEqHTML;
        eqOverlay.style.display = 'flex';
    });
    eqOverlay.addEventListener('click', () => eqOverlay.style.display = 'none');
    document.getElementById('eq-content').addEventListener('click', (e) => e.stopPropagation());

    // 綁定新增清單按鈕
    document.getElementById('btn-add-asset').onclick = () => addItem('assets');
    document.getElementById('btn-add-debt').onclick = () => addItem('debts');
    document.getElementById('btn-add-pre-inc').onclick = () => addItem('preIncomes');
    document.getElementById('btn-add-pre-exp').onclick = () => addItem('preExpenses');
    document.getElementById('btn-add-post-inc').onclick = () => addItem('postIncomes');
    document.getElementById('btn-add-post-exp').onclick = () => addItem('postExpenses');

    // 綁定所有數值異動時的重新計算
    const staticInputs = [
        'env-inflation', 'env-curAge', 'env-retAge', 'env-medical', 
        'core-principal', 'core-annual-add', 'core-pre-growth', 'core-pre-yield', 'core-stop-retire', 'core-post-growth', 'core-post-yield',
        'loan-value', 'loan-principal', 'loan-rate', 'loan-years', 'loan-growth',
        'sys-salary-val', 'sys-salary-growth'
    ];
    staticInputs.forEach(id => { document.getElementById(id).addEventListener('input', () => { if(typeof calculate === 'function') calculate(); }); });
    document.getElementById('core-stop-retire').addEventListener('change', () => { if(typeof calculate === 'function') calculate(); });

    // 啟動系統
    loadDataAndInitialize();

    },

    onActivate() {
        if (typeof calculate === 'function') calculate();
        if (assetChartInstance && typeof assetChartInstance.resize === 'function') {
            assetChartInstance.resize();
        }
    }
};
