// ==========================================
// 財務記帳本模組 (Accounting Module - ES Module)
// ==========================================
import { publishAccountSync } from '../../core/store.js';

        let pendingTransactions = []; 
        let parsedTransactions = [];  
        let currentTxIndex = 0;       
        let currentConflicts = [];    
        let currentConflictMode = 'none'; 
        
        let batchAgg = { '收入': 0, '消費': 0, '投資': 0, detail: {} };
        let monthAggs = {};     

        let eChartsInstances = {};    

        let currentExclusions = { expense: [], salary: [], invest: [] };

        const CAT_INCOME = ['薪資', '獎金', '股息', '其他收入', '投資賣出'];
        const CAT_INVEST = ['投資買入', '外幣轉匯'];
        const CAT_EXPENSE = ['信用卡', '現金提出', '固定支出', '電信費', '投資管理費', '其他支出'];

        function initDatabase() {
            let db = localStorage.getItem('financeDB');
            if (!db) { localStorage.setItem('financeDB', JSON.stringify([])); }
            
            let exc = localStorage.getItem('financeExclusions');
            if (exc) { currentExclusions = JSON.parse(exc); }
        }

        

        // ==========================================
        // 極端值校正中心邏輯
        // ==========================================
        function openExclusionModal() {
            let db = JSON.parse(localStorage.getItem('financeDB')) || [];
            if (db.length === 0) return;

            let latestInt = 0;
            let recent1YearDb = [];
            let latest = db[db.length - 1];
            if (latest.month) {
                let p = latest.month.split('-');
                latestInt = parseInt(p[0]) * 12 + parseInt(p[1]);
                recent1YearDb = db.filter(i => {
                    if(!i.month) return false;
                    let m = i.month.split('-');
                    let mInt = parseInt(m[0]) * 12 + parseInt(m[1]);
                    return mInt > latestInt - 12;
                });
            } else {
                recent1YearDb = db.slice(-12);
            }

            const container = document.getElementById('exclusion-list-container');
            container.innerHTML = '';

            const renderExclusionCategory = (title, arr, keyFn, typeKey) => {
                let validArr = arr.filter(i => keyFn(i) > 0);
                if(validArr.length === 0) return '';
                
                let sorted = [...validArr].sort((a,b) => keyFn(b) - keyFn(a));
                let top3 = sorted.slice(0, 3);
                let bottom3 = sorted.slice(-3).reverse(); 
                
                let displayItems = [];
                top3.forEach(i => displayItems.push({ item: i, label: '🔴 最高' }));
                bottom3.forEach(i => {
                    if(!displayItems.find(d => d.item.month === i.month)) {
                        displayItems.push({ item: i, label: '🟢 最低' });
                    }
                });
                
                let html = `<div style="font-weight: bold; color: var(--text-main); margin: 15px 0 8px; border-bottom: 2px solid #eee; padding-bottom: 4px; font-size: 14px;">${title}</div>`;
                
                displayItems.forEach(d => {
                    let val = keyFn(d.item);
                    let isExcluded = currentExclusions[typeKey] && currentExclusions[typeKey].includes(d.item.month);
                    let rowClass = isExcluded ? "exc-item excluded" : "exc-item";
                    let checked = isExcluded ? "" : "checked";
                    html += `
                        <div class="${rowClass}" id="exc-row-${typeKey}-${d.item.month}">
                            <div style="flex: 1; font-size: 13px;">
                                <span style="font-size:10px; background:#f0f2f5; padding:2px 4px; border-radius:3px; margin-right:5px; color:#555;">${d.label}</span>
                                ${d.item.month}
                            </div>
                            <div style="font-weight: bold; width: 80px; text-align: right; font-size: 13px;">$${val.toLocaleString()}</div>
                            <div style="margin-left: 15px;">
                                <label class="switch" style="transform: scale(0.8); margin: 0; margin-bottom: -4px;">
                                    <input type="checkbox" ${checked} onchange="toggleExclusion('${typeKey}', '${d.item.month}', this.checked)">
                                    <span class="slider"></span>
                                </label>
                            </div>
                        </div>
                    `;
                });
                return html;
            };

            container.innerHTML += renderExclusionCategory('🛍️ 消費支出 (影響生活費)', recent1YearDb, i => i.expense || 0, 'expense');
            container.innerHTML += renderExclusionCategory('💼 薪資收入 (影響加薪率)', recent1YearDb, i => (i.detail && i.detail['薪資']) ? i.detail['薪資'] : 0, 'salary');
            container.innerHTML += renderExclusionCategory('📈 投資買入 (影響預定投資)', recent1YearDb, i => i.invest || 0, 'invest');

            // 【修復 Bug】改用 classList.add 來觸發 CSS 淡入動畫
            document.getElementById('exclusion-modal-overlay').classList.add('active');
        }

        function toggleExclusion(typeKey, month, isIncluded) {
            if (!currentExclusions[typeKey]) currentExclusions[typeKey] = [];
            if (isIncluded) {
                currentExclusions[typeKey] = currentExclusions[typeKey].filter(m => m !== month);
                document.getElementById(`exc-row-${typeKey}-${month}`).classList.remove('excluded');
            } else {
                if (!currentExclusions[typeKey].includes(month)) currentExclusions[typeKey].push(month);
                document.getElementById(`exc-row-${typeKey}-${month}`).classList.add('excluded');
            }
        }

        function closeExclusionModal() {
            // 【修復 Bug】改用 classList.remove
            document.getElementById('exclusion-modal-overlay').classList.remove('active');
            initDatabase(); 
        }

        function saveExclusions() {
            localStorage.setItem('financeExclusions', JSON.stringify(currentExclusions));
            // 【修復 Bug】改用 classList.remove
            document.getElementById('exclusion-modal-overlay').classList.remove('active');
            renderAccountingDashboard();
            showAlert('儲存成功', '極端值設定已更新，平均數字已重新計算。', 'success');
        }
        // ==========================================


        function showPage(pageId) {
            document.querySelectorAll('#view-accounting .page').forEach(p => p.classList.remove('active'));
            document.getElementById(pageId).classList.add('active');
        }

        let alertConfirmCallback = null;
        function showAlert(title, message, type='success', callback=null) {
            document.getElementById('alertTitle').innerText = title;
            document.getElementById('alertMessage').innerText = message;
            let icon = document.getElementById('alertIcon');
            let actions = document.getElementById('alertActions');
            
            if (type === 'error') { 
                icon.innerText = '!'; icon.style.background = '#FDECEA'; icon.style.color = '#B25858';
                actions.innerHTML = `<button class="modal-btn" onclick="closeAlert(true)">確定</button>`;
            } else if (type === 'confirm') {
                icon.innerText = '?'; icon.style.background = '#FFF4E5'; icon.style.color = '#CF9236';
                actions.innerHTML = `
                    <button class="modal-btn cancel" onclick="closeAlert(false)">取消</button>
                    <button class="modal-btn" style="background: #B25858;" onclick="closeAlert(true)">確定清除</button>
                `;
            } else { 
                icon.innerText = '✓'; icon.style.background = '#E8F5E9'; icon.style.color = '#4E8765';
                actions.innerHTML = `<button class="modal-btn" onclick="closeAlert(true)">確定</button>`;
            }
            document.getElementById('customAlert').classList.add('active');
            alertConfirmCallback = callback;
        }

        function closeAlert(isConfirmed) {
            document.getElementById('customAlert').classList.remove('active');
            if (alertConfirmCallback) { 
                setTimeout(() => { alertConfirmCallback(isConfirmed); alertConfirmCallback = null; }, 300); 
            }
        }

        function confirmClearData() {
            showAlert("警告", "確定要清空所有歷史資料嗎？此動作無法復原。", 'confirm', function(isConfirmed) {
                if(isConfirmed) {
                    localStorage.setItem('financeDB', JSON.stringify([]));
                    localStorage.removeItem('financeExclusions');
                    initDatabase();
                    renderAccountingDashboard();
                    showAlert("已清除", "所有歷史資料已成功清空。", 'success');
                }
            });
        }

        function triggerUpload() { document.getElementById('fileInput').click(); }

        function processCombinedCSV(allDataArrays) {
            pendingTransactions = [];

            allDataArrays.forEach(data => {
                let headerIdx = data.findIndex(row => row.some(cell => typeof cell==='string' && ['交易日期','提出','存入'].includes(cell.trim())));
                if(headerIdx === -1) return;

                let headers = data[headerIdx].map(h => typeof h==='string' ? h.trim() : '');

                for(let i = headerIdx + 1; i < data.length; i++) {
                    let row = data[i]; let obj = {};
                    headers.forEach((h, j) => { if(h) obj[h] = (row[j] !== undefined && row[j] !== null) ? String(row[j]).trim() : ''; });
                    
                    let outAmt = parseFloat((obj['提出'] || '').replace(/,/g, '')) || 0;
                    let inAmt = parseFloat((obj['存入'] || '').replace(/,/g, '')) || 0;
                    let balAmt = parseFloat((obj['餘額'] || '').replace(/,/g, '')) || 0;
                    
                    let rawDate = (obj['交易日期'] || '').trim();
                    let dateVal = 0;
                    let formattedDateStr = rawDate;

                    if (rawDate.includes('/')) {
                        let parts = rawDate.split('/');
                        if (parts.length === 3) {
                            let y = parts[0]; let m = parts[1].padStart(2, '0'); let d = parts[2].padStart(2, '0');
                            dateVal = parseInt(y + m + d); formattedDateStr = `${y}/${m}/${d}`;
                        }
                    } else if (rawDate.includes('-')) {
                         let parts = rawDate.split('-');
                        if (parts.length === 3) {
                            let y = parts[0]; let m = parts[1].padStart(2, '0'); let d = parts[2].padStart(2, '0');
                            dateVal = parseInt(y + m + d); formattedDateStr = `${y}/${m}/${d}`;
                        }
                    } else {
                        dateVal = parseInt(rawDate.replace(/\D/g, '')) || 0;
                        if (dateVal >= 10000000) {
                             let str = dateVal.toString();
                             formattedDateStr = `${str.substring(0,4)}/${str.substring(4,6)}/${str.substring(6,8)}`;
                        }
                    }

                    if(outAmt === 0 && inAmt === 0) continue; 
                    if(dateVal < 10000000) continue; 

                    let year = Math.floor(dateVal / 10000);
                    let month = Math.floor((dateVal % 10000) / 100);
                    let monthKey = `${year}-${month.toString().padStart(2, '0')}`;

                    pendingTransactions.push({
                        dateStr: formattedDateStr, dateVal: dateVal, monthKey: monthKey,
                        desc: obj['說明'] || '-', memo: obj['備註'] || '-',
                        type: outAmt > 0 ? 'expense' : 'income', amount: outAmt > 0 ? outAmt : inAmt,
                        balance: balAmt
                    });
                }
            });

            if(pendingTransactions.length === 0) { showAlert('提示', '檔案中沒有擷取到有效的交易紀錄！', 'error'); return; }

            let incomingMonths = Array.from(new Set(pendingTransactions.map(t => t.monthKey)));
            let db = JSON.parse(localStorage.getItem('financeDB')) || [];
            let existingMonths = db.map(d => d.month);
            
            currentConflicts = incomingMonths.filter(m => existingMonths.includes(m));
            
            if (currentConflicts.length > 0) {
                document.getElementById('conflictMessage').innerText = `歷史紀錄中已存在以下月份的資料：\n【 ${currentConflicts.join(', ')} 】\n\n請問要覆蓋舊紀錄，還是捨棄本次重複月份的明細？`;
                document.getElementById('conflictAlert').classList.add('active');
            } else {
                startCategorization('none');
            }
        }

        function resolveConflict(mode) {
            document.getElementById('conflictAlert').classList.remove('active');
            startCategorization(mode);
        }

        function startCategorization(mode) {
            currentConflictMode = mode;
            if (mode === 'skip') parsedTransactions = pendingTransactions.filter(t => !currentConflicts.includes(t.monthKey));
            else parsedTransactions = [...pendingTransactions];

            if (parsedTransactions.length === 0) { showAlert('提示', '重複的月份皆已捨棄，無新資料可處理。', 'success'); return; }

            parsedTransactions.sort((a, b) => a.dateVal - b.dateVal);
            
            currentTxIndex = 0;
            batchAgg = { '收入': 0, '消費': 0, '投資': 0, detail: {} };
            monthAggs = {}; 
            
            updateCategorizeUI(); showPage('page-categorize');
        }

        function updateCategorizeUI() {
            const tx = parsedTransactions[currentTxIndex];
            document.getElementById('cat-progress').innerText = `處理月份：${tx.monthKey} ｜ 總進度：${currentTxIndex + 1} / ${parsedTransactions.length} 筆`;
            document.getElementById('tx-date').innerText = tx.dateStr; 
            
            let amtElement = document.getElementById('tx-amount');
            if(tx.type === 'expense') {
                amtElement.innerText = `- ${tx.amount.toLocaleString()}`; amtElement.className = 'tx-amount expense';
                document.getElementById('expense-buttons').style.display = 'block'; document.getElementById('income-buttons').style.display = 'none';
            } else {
                amtElement.innerText = `+ ${tx.amount.toLocaleString()}`; amtElement.className = 'tx-amount income';
                document.getElementById('expense-buttons').style.display = 'none'; document.getElementById('income-buttons').style.display = 'block';
            }
            document.getElementById('tx-desc').innerText = tx.desc; document.getElementById('tx-memo').innerText = tx.memo || '無備註';
        }

        function categorize(categoryName) {
            if(categoryName !== '忽略') {
                const tx = parsedTransactions[currentTxIndex];
                
                if (CAT_INVEST.includes(categoryName)) batchAgg['投資'] += tx.amount;
                else if (CAT_INCOME.includes(categoryName)) batchAgg['收入'] += tx.amount;
                else batchAgg['消費'] += tx.amount;
                batchAgg.detail[categoryName] = (batchAgg.detail[categoryName] || 0) + tx.amount;

                let mk = tx.monthKey;
                if(!monthAggs[mk]) monthAggs[mk] = { income: 0, expense: 0, invest: 0, detail: {}, balance: 0, maxDate: 0 };
                
                if (CAT_INVEST.includes(categoryName)) monthAggs[mk].invest += tx.amount;
                else if (CAT_INCOME.includes(categoryName)) monthAggs[mk].income += tx.amount;
                else monthAggs[mk].expense += tx.amount;
                monthAggs[mk].detail[categoryName] = (monthAggs[mk].detail[categoryName] || 0) + tx.amount;

                if(tx.dateVal >= monthAggs[mk].maxDate && tx.balance > 0) {
                    monthAggs[mk].maxDate = tx.dateVal; monthAggs[mk].balance = tx.balance;
                }
            }
            
            currentTxIndex++;
            if (currentTxIndex < parsedTransactions.length) updateCategorizeUI();
            else generateBatchReport();
        }

        function generateBatchReport() {
            let inc = batchAgg['收入']; let exp = batchAgg['消費']; let inv = batchAgg['投資'];
            
            document.getElementById('b-kpi-in').innerText = `$ ${inc.toLocaleString()}`;
            document.getElementById('b-kpi-out').innerText = `$ ${exp.toLocaleString()}`;
            document.getElementById('b-kpi-inv').innerText = `$ ${inv.toLocaleString()}`;

            let innerData = [];
            if(inv > 0) innerData.push({ value: inv, name: '資產投資', itemStyle: {color: '#4A6C8C'} });
            if(exp > 0) innerData.push({ value: exp, name: '純消費', itemStyle: {color: '#B25858'} });

            let outerData = [];
            let investColors = ['#4A6C8C', '#5F84A8', '#769DC4', '#8FB6E0']; 
            let investSorted = CAT_INVEST.map(cat => ({cat, val: batchAgg.detail[cat] || 0})).filter(x => x.val > 0).sort((a,b) => b.val - a.val);
            investSorted.forEach((item, idx) => outerData.push({ name: item.cat, value: item.val, itemStyle: { color: investColors[idx % investColors.length] } }));

            let expenseColors = ['#B25858', '#C96868', '#DF7A7A', '#F28E8E', '#FFB3B3', '#FFD1D1'];
            let expenseSorted = CAT_EXPENSE.map(cat => ({cat, val: batchAgg.detail[cat] || 0})).filter(x => x.val > 0).sort((a,b) => b.val - a.val);
            expenseSorted.forEach((item, idx) => outerData.push({ name: item.cat, value: item.val, itemStyle: { color: expenseColors[idx % expenseColors.length] } }));

            if (eChartsInstances.doughnut) eChartsInstances.doughnut.setOption({
                tooltip: { trigger: 'item', formatter: '{a} <br/>{b}: $ {c} ({d}%)', backgroundColor: 'rgba(255,255,255,0.95)', textStyle: {color: '#2C3E50'} },
                series: [
                    { name: '宏觀分類', type: 'pie', selectedMode: 'single', radius: [0, '35%'], label: { position: 'inner', fontSize: 11, color: '#FFF' }, labelLine: { show: false }, itemStyle: { borderColor: '#FFFFFF', borderWidth: 2, borderRadius: 4 }, data: innerData },
                    { name: '流出細項', type: 'pie', radius: ['50%', '75%'], label: { fontSize: 11, color: '#2C3E50' }, itemStyle: { borderColor: '#FFFFFF', borderWidth: 3, borderRadius: 5 }, data: outerData }
                ]
            });

            let nodes = [ { name: '總匯入資金', itemStyle: { color: '#2C3E50' }, label: {show: false} } ];
            let links = [];

            CAT_INCOME.forEach(cat => { let val = batchAgg.detail[cat]; if(val > 0) { nodes.push({ name: cat, itemStyle: { color: '#4E8765' }, label: { position: 'right' } }); links.push({ source: cat, target: '總匯入資金', value: val }); } });
            CAT_INVEST.forEach(cat => { let val = batchAgg.detail[cat]; if(val > 0) { nodes.push({ name: cat, itemStyle: { color: '#4A6C8C' }, label: { position: 'left' } }); links.push({ source: '總匯入資金', target: cat, value: val }); } });
            CAT_EXPENSE.forEach(cat => { let val = batchAgg.detail[cat]; if(val > 0) { nodes.push({ name: cat, itemStyle: { color: '#B25858' }, label: { position: 'left' } }); links.push({ source: '總匯入資金', target: cat, value: val }); } });

            let balanceFlow = inc - exp - inv;
            if(balanceFlow > 0) { nodes.push({ name: '現金流剩餘', itemStyle: { color: '#CF9236' }, label: { position: 'left' } }); links.push({ source: '總匯入資金', target: '現金流剩餘', value: balanceFlow }); } 
            else if (balanceFlow < 0) { nodes.push({ name: '動用存款(超支)', itemStyle: { color: '#B25858' }, label: { position: 'right' } }); links.push({ source: '動用存款(超支)', target: '總匯入資金', value: Math.abs(balanceFlow) }); }

            if (eChartsInstances.sankey) eChartsInstances.sankey.setOption({
                tooltip: { trigger: 'item', formatter: p => p.dataType==='edge' ? `${p.data.source} ➔ ${p.data.target}<br/>$ ${p.data.value.toLocaleString()}` : `${p.name}<br/>$ ${p.value.toLocaleString()}`, backgroundColor: 'rgba(255, 255, 255, 0.95)', borderColor: '#E0E6ED', borderWidth: 1, textStyle: { color: '#2C3E50' } },
                series: { type: 'sankey', layout: 'none', draggable: false, left: '5%', right: '5%', top: '5%', bottom: '5%', data: nodes, links: links, lineStyle: { color: 'source', curveness: 0.5, opacity: 0.4 }, label: { color: '#1A252F', fontSize: 13, fontWeight: 600, textBorderColor: '#FFFFFF', textBorderWidth: 2 } }
            });

            let listHtml = '';
            let sortedDetails = Object.entries(batchAgg.detail).sort((a,b) => b[1] - a[1]); 
            let maxAmt = sortedDetails.length > 0 ? sortedDetails[0][1] : 1;
            
            sortedDetails.forEach(([name, amt]) => {
                if(amt === 0) return;
                let pct = (amt / maxAmt) * 100;
                let colorClass = CAT_INVEST.includes(name) ? 'invest' : (CAT_INCOME.includes(name) ? 'income' : 'expense');
                listHtml += `
                <div class="expense-item"><div class="item-header"><span class="item-name">${name}</span><span class="item-amount">$ ${amt.toLocaleString()}</span></div><div class="progress-bar-bg"><div class="progress-bar-fill ${colorClass}" style="width: ${pct}%;"></div></div></div>`;
            });
            document.getElementById('batch-detail-list').innerHTML = listHtml;

            showPage('page-monthly');
        }

        function saveToDatabase() {
            let db = JSON.parse(localStorage.getItem('financeDB')) || [];
            if (currentConflictMode === 'overwrite') db = db.filter(d => !currentConflicts.includes(d.month));

            for (let mk in monthAggs) {
                let mData = monthAggs[mk];
                let existingIdx = db.findIndex(d => d.month === mk);
                if (existingIdx >= 0) db[existingIdx] = { month: mk, income: mData.income, expense: mData.expense, invest: mData.invest, balance: mData.balance, detail: mData.detail };
                else db.push({ month: mk, income: mData.income, expense: mData.expense, invest: mData.invest, balance: mData.balance, detail: mData.detail });
            }
            db.sort((a, b) => a.month.localeCompare(b.month));
            localStorage.setItem('financeDB', JSON.stringify(db));

            showAlert("寫入成功", `批次資料已成功分裝並寫入歷史資料庫！`, 'success', function() {
                renderAccountingDashboard(); showPage('page-historical');
            });
        }

        function renderAccountingDashboard() {
            let db = JSON.parse(localStorage.getItem('financeDB')) || [];
            
            if(db.length === 0) {
                document.getElementById('kpi-month').innerText = '尚無資料';
                ['kpi-balance', 'kpi-income', 'kpi-expense', 'kpi-invest', 'kpi-avg-in', 'kpi-avg-out', 'kpi-avg-inv', 'kpi-total-avg-in', 'kpi-total-avg-out', 'kpi-total-avg-inv'].forEach(id => {
                    document.getElementById(id).innerText = (id==='kpi-balance' || id==='kpi-income' || id==='kpi-expense' || id==='kpi-invest') ? '$ 0' : '0';
                });
                if (eChartsInstances.trend) eChartsInstances.trend.clear(); 
                if (eChartsInstances.balanceNet) eChartsInstances.balanceNet.clear(); 
                if (eChartsInstances.heatmap) eChartsInstances.heatmap.clear(); 
                if (eChartsInstances.compare) eChartsInstances.compare.clear();
                
                publishAccountSync({
                    latestBalance: 0, avgSalary: 0, avgExpense: 0, avgInvest: 0, salaryGrowth: 3.0, timestamp: new Date().getTime()
                });
                return;
            }

            let latest = db[db.length - 1] || {};
            document.getElementById('kpi-month').innerText = latest.month ? `${latest.month.substring(2,4)}年${latest.month.substring(5,7)}月` : '無';
            document.getElementById('kpi-balance').innerText = `$ ${(latest.balance || 0).toLocaleString()}`; 
            document.getElementById('kpi-income').innerText = `$ ${(latest.income || 0).toLocaleString()}`;
            document.getElementById('kpi-expense').innerText = `$ ${(latest.expense || 0).toLocaleString()}`;
            document.getElementById('kpi-invest').innerText = `$ ${(latest.invest || 0).toLocaleString()}`;

            let latestInt = 0;
            let recent1YearDb = [];
            let previous1YearDb = [];

            if (latest.month) {
                let p = latest.month.split('-');
                latestInt = parseInt(p[0]) * 12 + parseInt(p[1]);
                
                recent1YearDb = db.filter(i => {
                    if(!i.month) return false;
                    let m = i.month.split('-');
                    let mInt = parseInt(m[0]) * 12 + parseInt(m[1]);
                    return mInt > latestInt - 12;
                });
                
                previous1YearDb = db.filter(i => {
                    if(!i.month) return false;
                    let m = i.month.split('-');
                    let mInt = parseInt(m[0]) * 12 + parseInt(m[1]);
                    return mInt <= latestInt - 12 && mInt > latestInt - 24;
                });
            } else {
                recent1YearDb = db.slice(-12);
            }

            let getValidSum = (dataArr, valFn, typeKey) => {
                let sum = 0; 
                let excludedCount = 0;
                dataArr.forEach(i => {
                    if (currentExclusions[typeKey] && currentExclusions[typeKey].includes(i.month)) {
                        excludedCount++;
                    } else {
                        sum += valFn(i);
                    }
                });
                return { sum, count: Math.max(1, 12 - excludedCount) };
            };

            let expData = getValidSum(recent1YearDb, i => i.expense || 0, 'expense');
            let invData = getValidSum(recent1YearDb, i => i.invest || 0, 'invest');
            let inData = getValidSum(recent1YearDb, i => i.income || 0, 'salary');
            let salDataThis = getValidSum(recent1YearDb, i => (i.detail && i.detail['薪資']) ? i.detail['薪資'] : 0, 'salary');
            let salDataLast = getValidSum(previous1YearDb, i => (i.detail && i.detail['薪資']) ? i.detail['薪資'] : 0, 'salary');

            let calcAvgIn = Math.round(inData.sum / inData.count);
            let calcAvgOut = Math.round(expData.sum / expData.count);
            let calcAvgInv = Math.round(invData.sum / invData.count);
            let avgSalary = Math.round(salDataThis.sum / salDataThis.count);

            document.getElementById('kpi-avg-in').innerText = calcAvgIn.toLocaleString();
            document.getElementById('kpi-avg-out').innerText = calcAvgOut.toLocaleString();
            document.getElementById('kpi-avg-inv').innerText = calcAvgInv.toLocaleString();

            let totalMonthsSpan = db.length === 1 ? 12 : db.length;
            document.getElementById('kpi-total-avg-in').innerText = Math.round(db.reduce((s, i) => s + (i.income || 0), 0) / totalMonthsSpan).toLocaleString();
            document.getElementById('kpi-total-avg-out').innerText = Math.round(db.reduce((s, i) => s + (i.expense || 0), 0) / totalMonthsSpan).toLocaleString();
            document.getElementById('kpi-total-avg-inv').innerText = Math.round(db.reduce((s, i) => s + (i.invest || 0), 0) / totalMonthsSpan).toLocaleString();

            let annualizedThisYear = avgSalary * 12;
            let annualizedLastYear = Math.round(salDataLast.sum / salDataLast.count) * 12;
            let calculatedSalaryGrowth = 3.0;
            
            if (previous1YearDb.length > 0 && annualizedLastYear > 0) {
                calculatedSalaryGrowth = ((annualizedThisYear / annualizedLastYear) - 1) * 100;
                if (calculatedSalaryGrowth > 100) calculatedSalaryGrowth = 100;
                if (calculatedSalaryGrowth < -100) calculatedSalaryGrowth = -100;
            }

            const syncAccountData = {
                latestBalance: latest.balance || 0,
                avgSalary: avgSalary,
                avgExpense: calcAvgOut,
                avgInvest: calcAvgInv,
                salaryGrowth: parseFloat(calculatedSalaryGrowth.toFixed(1)),
                timestamp: new Date().getTime()
            };
            publishAccountSync(syncAccountData);

            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            let trendMonths = db.map(i => {
                if(!i.month) return '';
                let y = i.month.substring(0, 4);
                let m = parseInt(i.month.substring(5, 7), 10) - 1;
                return `${y} ${monthNames[m]}`; 
            }); 
            
            let trendIn = db.map(i => Math.round((i.income || 0)/1000) || 0);
            let trendOut = db.map(i => Math.round((i.expense || 0)/1000) || 0);
            let trendInv = db.map(i => Math.round((i.invest || 0)/1000) || 0);
            let trendBal = db.map(i => Math.round((i.balance || 0)/1000) || 0);
            let trendNet = db.map(i => Math.round(((i.income || 0) - (i.expense || 0))/1000) || 0); 
            
            let totalLen = trendMonths.length;
            let showIndices = [];
            if (totalLen <= 5) {
                for(let i = 0; i < totalLen; i++) showIndices.push(i);
            } else {
                for(let i = 0; i < 5; i++) showIndices.push(Math.round(i * (totalLen - 1) / 4));
            }

            if (eChartsInstances.trend) eChartsInstances.trend.setOption({
                tooltip: { trigger: 'axis' }, 
                legend: { data: ['收入', '消費', '投資'], bottom: 0, textStyle: {fontSize: 11} },
                grid: { left: '3%', right: '3%', top: '10%', bottom: '15%', containLabel: true },
                xAxis: { 
                    type: 'category', 
                    data: trendMonths, 
                    axisTick: { alignWithLabel: true },
                    axisLabel: { 
                        fontSize: 10,
                        interval: function (index) { return showIndices.includes(index); }
                    } 
                }, 
                yAxis: { type: 'value', axisLabel: { formatter: '{value}k' } },
                series: [
                    { name: '收入', type: 'line', smooth: true, symbol: 'none', itemStyle: { color: '#4E8765' }, lineStyle: { width: 3 }, data: trendIn },
                    { name: '消費', type: 'line', smooth: true, symbol: 'none', itemStyle: { color: '#B25858' }, lineStyle: { width: 3 }, data: trendOut },
                    { name: '投資', type: 'line', smooth: true, symbol: 'none', itemStyle: { color: '#4A6C8C' }, lineStyle: { width: 3 }, data: trendInv }
                ]
            }, true);

            if (eChartsInstances.balanceNet) eChartsInstances.balanceNet.setOption({
                tooltip: { trigger: 'axis' },
                legend: { data: ['銀行餘額', '當月淨結餘'], bottom: 0, textStyle: {fontSize: 11} },
                grid: { left: '3%', right: '3%', top: '10%', bottom: '15%', containLabel: true },
                xAxis: { 
                    type: 'category', 
                    data: trendMonths, 
                    axisTick: { alignWithLabel: true },
                    axisLabel: { 
                        fontSize: 10,
                        interval: function (index) { return showIndices.includes(index); }
                    } 
                }, 
                yAxis: { 
                    type: 'value',
                    axisLabel: { formatter: '{value}k' }, 
                    nameTextStyle: { color: '#7F8C8D', fontSize: 10 }
                },
                series: [
                    { 
                        name: '銀行餘額', type: 'line', smooth: true, symbol: 'none', 
                        itemStyle: { color: '#CF9236' }, lineStyle: { width: 3, type: 'solid' }, data: trendBal 
                    },
                    { 
                        name: '當月淨結餘', type: 'line', smooth: true, symbol: 'none', 
                        itemStyle: { color: '#4E8765' }, lineStyle: { width: 3 }, data: trendNet,
                        markLine: {
                            data: [ { yAxis: 0 } ],
                            symbol: 'none',
                            label: { show: false },
                            lineStyle: { color: '#95A5A6', type: 'solid', width: 1 }
                        }
                    }
                ]
            }, true);

            let hmCategories = ['薪資', '獎金', '股息', '其他收入', '投資賣出', '投資買入', '外幣轉匯', '信用卡', '現金提出', '固定支出', '電信費', '其他支出']; 
            let hmIncomeData = [], hmInvestData = [], hmExpenseData = [];
            
            let displayDb = db;
            let displayMonths = displayDb.map(i => {
                if(!i.month) return '';
                let y = i.month.substring(0, 4);
                let m = parseInt(i.month.substring(5, 7), 10) - 1;
                return `${y} ${monthNames[m]}`;
            });

            displayDb.forEach((item, i) => {
                let detail = item.detail || {};
                hmCategories.forEach((cat, j) => {
                    let val = ((detail[cat] || 0) / 10000) || 0; 
                    if (j <= 4) hmIncomeData.push([i, j, val]);
                    else if (j >= 5 && j <= 6) hmInvestData.push([i, j, val]);
                    else hmExpenseData.push([i, j, val]);
                });
            });

            let dataZoomConfig = [];
            if (displayMonths.length > 1) {
                let spanValue = Math.min(11, displayMonths.length - 1);
                let startIdx = Math.max(0, displayMonths.length - 12);
                dataZoomConfig = [
                    { 
                        type: 'slider', show: true, xAxisIndex: 0, bottom: 0, height: 18, 
                        startValue: startIdx, endValue: displayMonths.length - 1, 
                        minValueSpan: spanValue, maxValueSpan: spanValue, 
                        zoomLock: true, 
                        borderColor: 'transparent', backgroundColor: '#f0f2f5', fillerColor: 'rgba(44,62,80,0.15)' 
                    },
                    { 
                        type: 'inside', xAxisIndex: 0, zoomLock: true,
                        minValueSpan: spanValue, maxValueSpan: spanValue
                    }
                ];
            }

            if (eChartsInstances.heatmap) eChartsInstances.heatmap.setOption({
                tooltip: { position: 'top', formatter: p => `${displayMonths[p.value[0]]} ${hmCategories[p.value[1]]}<br/>$ ${(p.value[2]*10000).toLocaleString()}`, backgroundColor: 'rgba(255, 255, 255, 0.95)', borderColor: '#E0E6ED', borderWidth: 1, textStyle: { color: '#2C3E50' } },
                grid: { height: '75%', top: '2%', left: '20%', right: '2%' }, 
                dataZoom: dataZoomConfig,
                xAxis: { type: 'category', data: displayMonths, axisLabel: { interval: 0, fontSize: 10, color: '#7F8C8D', rotate: 45 } },
                yAxis: { type: 'category', data: hmCategories, axisLabel: { color: (val, idx) => { if(idx<=4) return '#4E8765'; if(idx>=5&&idx<=6) return '#4A6C8C'; return '#2C3E50'; }, fontWeight: 600, fontSize: 10 } },
                visualMap: [ { seriesIndex: 0, min: 0, max: 12, inRange: { color: ['#F0F7F3', '#388E3C'] }, show: false }, { seriesIndex: 1, min: 0, max: 8, inRange: { color: ['#F0F4F8', '#4A6C8C'] }, show: false }, { seriesIndex: 2, min: 0, max: 5, inRange: { color: ['#F9FBFD', '#B25858'] }, show: false } ],
                series: [
                    { name: '收入', type: 'heatmap', data: hmIncomeData, label: { show: true, formatter: p => p.value[2]>0 ? p.value[2].toFixed(1) : '', fontSize: 9 }, itemStyle: { borderColor: '#FFF', borderWidth: 2 } },
                    { name: '投資', type: 'heatmap', data: hmInvestData, label: { show: true, formatter: p => p.value[2]>0 ? p.value[2].toFixed(1) : '', fontSize: 9 }, itemStyle: { borderColor: '#FFF', borderWidth: 2 } },
                    { name: '消費', type: 'heatmap', data: hmExpenseData, label: { show: true, formatter: p => p.value[2]>0 ? p.value[2].toFixed(1) : '', fontSize: 9 }, itemStyle: { borderColor: '#FFF', borderWidth: 2 } }
                ]
            }, true);

            let compareCats = ['其他支出', '投資買入', '電信費', '固定支出', '現金提出', '信用卡'];
            let latestDetail = latest.detail || {};
            let avgDetail = {};
            
            compareCats.forEach(cat => { 
                let sum = 0;
                let isInv = cat === '投資買入';
                let count = isInv ? invData.count : expData.count;
                let typeKey = isInv ? 'invest' : 'expense';
                
                recent1YearDb.forEach(i => {
                    if (!(currentExclusions[typeKey] && currentExclusions[typeKey].includes(i.month))) {
                        sum += ((i.detail || {})[cat] || 0);
                    }
                });
                avgDetail[cat] = sum / count; 
            });

            if (eChartsInstances.compare) eChartsInstances.compare.setOption({
                tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } }, legend: { data: ['最新月花費', '近1年平均'], bottom: 0 },
                grid: { left: '3%', right: '5%', top: '5%', bottom: '15%', containLabel: true }, xAxis: { type: 'value', axisLabel: { formatter: '{value}k' } },
                yAxis: { type: 'category', data: compareCats, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { fontWeight: 500 } },
                series: [
                    { name: '最新月花費', type: 'bar', itemStyle: { color: '#B25858', borderRadius: [0,4,4,0] }, data: compareCats.map(c => (((latestDetail[c]||0)/1000)||0).toFixed(1)) },
                    { name: '近1年平均', type: 'bar', itemStyle: { color: '#E0E6ED', borderRadius: [0,4,4,0] }, data: compareCats.map(c => ((avgDetail[c]/1000)||0).toFixed(1)) }
                ]
            }, true);
        }

function resizeAccountingCharts() {
    Object.values(eChartsInstances).forEach(inst => {
        if (inst && typeof inst.resize === 'function') inst.resize();
    });
}

export const accountingController = {
    onMount() {
        window.openExclusionModal = openExclusionModal;
        window.closeExclusionModal = closeExclusionModal;
        window.saveExclusions = saveExclusions;
        window.toggleExclusion = toggleExclusion;
        window.closeAlert = closeAlert;
        window.confirmClearData = confirmClearData;
        window.triggerUpload = triggerUpload;
        window.resolveConflict = resolveConflict;
        window.categorize = categorize;
        window.saveToDatabase = saveToDatabase;

        initDatabase();

        if (typeof window.echarts !== 'undefined') {
            const initChart = (id) => {
                const el = document.getElementById(id);
                return el ? window.echarts.init(el) : null;
            };
            eChartsInstances.trend = initChart('trendChart');
            eChartsInstances.balanceNet = initChart('balanceNetChart');
            eChartsInstances.heatmap = initChart('heatmapChart');
            eChartsInstances.compare = initChart('compareChart');
            eChartsInstances.sankey = initChart('sankeyChart');
            eChartsInstances.doughnut = initChart('doughnutChart');

            if (typeof ResizeObserver !== 'undefined') {
                const observer = new ResizeObserver(entries => {
                    entries.forEach(entry => {
                        const chartInstance = window.echarts.getInstanceByDom(entry.target);
                        if (chartInstance) chartInstance.resize();
                    });
                });
                document.querySelectorAll('#view-accounting .chart-container').forEach(el => observer.observe(el));
            }
        }

        document.getElementById('fileInput').addEventListener('change', function(e) {
            const files = Array.from(e.target.files);
            if(files.length === 0) return;
            
            let allParsedData = [];
            let filesRead = 0;
            
            files.forEach(file => {
                const reader = new FileReader();
                reader.readAsText(file, 'big5'); 
                reader.onload = function(event) {
                    Papa.parse(event.target.result, {
                        header: false, skipEmptyLines: true,
                        complete: function(results) { 
                            allParsedData.push(results.data);
                            filesRead++;
                            if(filesRead === files.length) {
                                processCombinedCSV(allParsedData);
                            }
                        }
                    });
                };
            });
            this.value = ''; 
        });

        renderAccountingDashboard();
    },

    onActivate() {
        renderAccountingDashboard();
        resizeAccountingCharts();
    }
};
