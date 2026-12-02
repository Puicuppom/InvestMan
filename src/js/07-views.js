    // ลงทุนแมน · สลับหน้า (ปัดซ้าย/ขวา) · ตัวกรอง · สรุป · รายปี
    /* ปัดซ้าย/ขวาบนเนื้อหาเพื่อเปลี่ยนแท็บ (มือถือ) */
    const VIEW_ORDER = ['summary', 'analysis', 'retirement'];
    (() => {
        const app = document.getElementById('app-container');
        if (!app) return;
        let st = null;
        const scrollsX = el => {
            for (let n = el; n && n !== app; n = n.parentElement) {
                if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
            }
            return false;
        };
        app.addEventListener('touchstart', e => {
            if (e.touches.length !== 1) { st = null; return; }
            const t = /** @type {Element} */ (e.target);
            if (t.closest('input, select, textarea, button, .modal-container, header, .ip-bar') || scrollsX(t)) { st = null; return; }
            st = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
        }, { passive: true });
        app.addEventListener('touchend', e => {
            if (!st) return;
            const dx = e.changedTouches[0].clientX - st.x, dy = e.changedTouches[0].clientY - st.y;
            const quick = Date.now() - st.t < 700;
            st = null;
            if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
            const i = VIEW_ORDER.indexOf(currentView);
            const next = VIEW_ORDER[i + (dx < 0 ? 1 : -1)];
            if (next) setView(next, dx < 0 ? 'left' : 'right');
        }, { passive: true });
    })();

    const setView = (view, dir) => {
        currentView = view;
        const viewEl = { summary: summaryView, analysis: analysisView, retirement: retirementView }[view];
        if (dir && viewEl) {
            viewEl.classList.remove('slide-left', 'slide-right');
            void viewEl.offsetWidth;
            viewEl.classList.add(dir === 'left' ? 'slide-left' : 'slide-right');
            document.querySelector('.view-toggle')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        document.querySelectorAll('.view-toggle-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector(`.view-toggle-btn[onclick="setView('${view}')"]`).classList.add('active');
        summaryView.classList.toggle('hidden', view !== 'summary');
        analysisView.classList.toggle('hidden', view !== 'analysis');
        retirementView.classList.toggle('hidden', view !== 'retirement');
        const isAuxiliaryView = view === 'analysis' || view === 'retirement';
        addInvestmentSection.classList.toggle('hidden', isAuxiliaryView);
        if (view === 'retirement') {
            const openNonCash = allInvestments.filter(inv => !isCashInvestment(inv) && remainingCost(inv) > 0);
            const cashValue = allInvestments.filter(isCashInvestment).reduce((acc, t) => acc + remainingValue(t), 0);
            const securitiesValue = openNonCash.reduce((acc, t) => acc + remainingValue(t), 0);
            retirementInitialInvestmentEl.value = formatNumberInput((securitiesValue + cashValue).toFixed(0));
        }
        renderUI();
    };
    
    const setupFilters = () => {
    const today = new Date();
    const currentYear = today.getFullYear();
    filterMonthEl.innerHTML = '<option value="all" selected>ทุกเดือน</option>'; 
    const months = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
    months.forEach((month, index) => {
        filterMonthEl.innerHTML += `<option value="${index + 1}">${month}</option>`;
    });
    const yearsWithData = [...new Set(allInvestments.map(inv => new Date(inv.investment_date).getFullYear()))];
    const years = yearsWithData.length > 0 ? yearsWithData : [currentYear];
    const minYear = Math.min(...years);
    const maxYear = Math.max(currentYear, ...years);
    filterYearEl.innerHTML = '<option value="all" selected>ทุกปี</option>'; 
    for (let year = maxYear; year >= minYear; year--) {
        filterYearEl.innerHTML += `<option value="${year}">${year + 543}</option>`;
    }
};

    const renderUI = () => {
        const selectedMonth = filterMonthEl.value;
        const selectedYear = filterYearEl.value;
        let filteredInvestments = allInvestments.filter(inv => remainingCost(inv) > 0.00001);
        if (currentView === 'summary') {
            if (selectedYear !== 'all') filteredInvestments = filteredInvestments.filter(inv => new Date(inv.investment_date).getFullYear() === Number(selectedYear));
            if (selectedMonth !== 'all') filteredInvestments = filteredInvestments.filter(inv => (new Date(inv.investment_date).getMonth() + 1) === Number(selectedMonth));
        }
        updateDashboard(allInvestments); 
        if (currentView === 'summary') renderSummaryByType(filteredInvestments); 
        else if (currentView === 'analysis') renderAnalysisView(allInvestments); 
    };

    const updateDashboard = (investments) => {
        const openLots = investments.filter(inv => remainingCost(inv) > 0.00001);
        const totalInvestment = openLots.filter(inv => !isCashInvestment(inv)).reduce((acc, t) => acc + remainingCost(t), 0);
        const securitiesValue = openLots.filter(inv => !isCashInvestment(inv)).reduce((acc, t) => acc + remainingValue(t), 0);
        const cashValue = openLots.filter(isCashInvestment).reduce((acc, t) => acc + remainingValue(t), 0);
        const currentValue = securitiesValue + cashValue;
        const profitLoss = currentValue - totalInvestment;
        const profitLossPercent = totalInvestment > 0 ? (profitLoss / totalInvestment) * 100 : 0;
        document.getElementById('total-investment').innerHTML = `฿${formatAbbreviatedMoney(totalInvestment)}`;
        document.getElementById('current-value').innerHTML = `฿${formatAbbreviatedMoney(currentValue)}`;
        const profitLossEl = document.getElementById('profit-loss');
        const plClass = profitLoss >= 0 ? 'positive' : 'negative';
        profitLossEl.innerHTML = `฿${formatAbbreviatedMoney(profitLoss)} <span class="sub-amount ${plClass}">(${profitLossPercent.toFixed(2)}%)</span>`;
        profitLossEl.className = `amount ${plClass}`;
    };
    
    window.toggleDetails = (type) => {
        const detailsRow = document.getElementById(`details-for-${type.replace(/\s/g, '-')}`);
        if (detailsRow) detailsRow.classList.toggle('hidden');
    };
    
    const renderSummaryByType = (investments) => {
        const tableEl = document.getElementById('summary-table');
        if (investments.length === 0) {
            tableEl.innerHTML = `<thead><tr><th>ประเภทสินทรัพย์</th><th>เงินลงทุน</th><th>มูลค่าปัจจุบัน</th><th>กำไร/ขาดทุน</th><th>% กำไร/ขาดทุน</th><th>จัดการ</th></tr></thead><tbody><tr><td colspan="6" style="text-align:center; padding: 20px;">ไม่พบรายการลงทุนในเดือน/ปีที่เลือก</td></tr></tbody>`;
            return;
        }
        const summaryData = investments.reduce((acc, t) => {
            const remCost = remainingCost(t);
            const remValue = remainingValue(t);
            if (remCost <= 0.00001 && remValue <= 0.00001) return acc;
            if (!acc[t.asset_type]) { acc[t.asset_type] = { investment: 0, currentValue: 0, items: [] }; }
            acc[t.asset_type].investment += remCost;
            acc[t.asset_type].currentValue += remValue;
            acc[t.asset_type].items.push(t);
            return acc;
        }, {});
        let tableHTML = `<thead><tr><th>ประเภทสินทรัพย์</th><th>เงินลงทุน</th><th>มูลค่าปัจจุบัน</th><th>กำไร/ขาดทุน</th><th>% กำไร/ขาดทุน</th><th>จัดการ</th></tr></thead><tbody>`;
        Object.keys(summaryData).sort((a, b) => {
            const d = typeSortIndex(a) - typeSortIndex(b);
            return d !== 0 ? d : a.localeCompare(b, 'th');
        }).forEach(type => {
            const data = summaryData[type];
            const profitLoss = data.currentValue - data.investment;
            const percent = data.investment > 0 ? (profitLoss / data.investment) * 100 : 0;
            const typeId = escapeHtml(type.replace(/\s/g, '-'));
            const escapedType = escapeHtml(type.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
            tableHTML += `<tr class="summary-row" onclick="toggleDetails('${escapedType}')">
                <td data-label="ประเภท"><span class="type-ico" aria-hidden="true">${escapeHtml(Array.from(type)[0] || '•')}</span><span class="type-name">${escapeHtml(type)}</span> <button class="btn-small btn-mobile-only" onclick="event.stopPropagation(); openUpdateValueModal('${escapedType}')">อัปเดต</button></td>
                <td data-label="เงินลงทุน">${formatAbbreviatedMoney(data.investment)}</td>
                <td data-label="มูลค่าปัจจุบัน">${formatAbbreviatedMoney(data.currentValue)}</td>
                <td data-label="กำไร/ขาดทุน" class="${profitLoss >= 0 ? 'positive' : 'negative'}">${formatAbbreviatedMoney(profitLoss)}</td>
                <td data-label="% กำไร/ขาดทุน" class="${percent >= 0 ? 'positive' : 'negative'}">${percent.toFixed(2)}%</td>
                <td data-label="จัดการ" class="desktop-only-cell">
                    <button class="btn-small btn-secondary" onclick="event.stopPropagation(); openUpdateValueModal('${escapedType}')">อัปเดตมูลค่ารวม</button>
                </td>
            </tr>`;
            tableHTML += `<tr id="details-for-${typeId}" class="details-row hidden"><td colspan="6" class="details-content">`;
            if (data.items.length > 0) {
                 data.items.sort((a,b) => new Date(b.investment_date).getTime() - new Date(a.investment_date).getTime()).forEach(t => {
                    const remCost = remainingCost(t);
                    const remValue = remainingValue(t);
                    const itemProfitLoss = remValue - remCost;
                    const itemClass = itemProfitLoss >= 0 ? 'positive' : 'negative';
                    const formattedDate = new Date(t.investment_date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
                    const soldHint = remCost < Number(t.amount) - 0.00001 ? ` · เหลือต้นทุน ฿${formatMoney(remCost)}` : '';
                    const escapedName = escapeHtml(t.asset_name.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
                    // แถวเดียว 2 บรรทัด: ชื่อ · วันที่ | มูลค่า  /  ลงทุน | ปุ่ม (ขาย ส้ม · แก้ไข เทา · ลบ แดง)
                    tableHTML += `<div class="investment-item inv-compact">
                        <div class="inv-l">
                            <span class="inv-name"><b>${escapeHtml(t.asset_name)}</b> <small>${formattedDate}</small></span>
                            <span class="inv-cost">ลงทุน ฿${formatMoney(t.amount)}${soldHint}</span>
                        </div>
                        <div class="inv-r">
                            <span class="${itemClass} inv-val">฿${formatMoney(remValue)} <small>(${itemProfitLoss >= 0 ? '+' : ''}${formatMoney(itemProfitLoss)})</small></span>
                            <div class="investment-item-buttons">
                                ${isCashInvestment(t) ? '' : `<button class="inv-btn sell" onclick="event.stopPropagation(); openSellModalForHolding('${escapedType}', '${escapedName}')">ขาย</button>`}
                                <button class="inv-btn edit" onclick="event.stopPropagation(); openEditModal(${t.id})">แก้ไข</button>
                                <button class="inv-btn del" onclick="event.stopPropagation(); removeInvestment(${t.id})" aria-label="ลบ">ลบ</button>
                            </div>
                        </div>
                    </div>`;
                });
            }
            tableHTML += `</td></tr>`;
        });
        tableHTML += `</tbody>`; tableEl.innerHTML = tableHTML;
    };
    
    const renderAnalysisView = (investments) => {
        const tableEl = document.getElementById('yearly-summary-table');
        if (investments.length === 0) { tableEl.innerHTML = '<tr><td colspan="8" style="text-align:center; padding: 20px;">ยังไม่มีข้อมูลการลงทุน</td></tr>'; return; }
        const sortedInvestments = [...investments].sort((a, b) => new Date(a.investment_date).getTime() - new Date(b.investment_date).getTime());
        const firstYear = new Date(sortedInvestments[0].investment_date).getFullYear();
        const lastYear = new Date().getFullYear();
        let yearlyData = {}; let lastYearPortfolioValue = 0;
        for (let year = firstYear; year <= lastYear; year++) {
            const yearEnd = toYearEndDate(year);
            const buysInYear = sortedInvestments.filter(t =>
                !isCashInvestment(t) && !t.funded_from_cash && new Date(t.investment_date).getFullYear() === year
            );
            const newInvestment = buysInYear.reduce((sum, t) => sum + Number(t.amount), 0);

            const heldNonCash = sortedInvestments.filter(t =>
                !isCashInvestment(t) && t.investment_date <= yearEnd && remainingCost(t, yearEnd) > 0.00001
            );
            const heldCash = sortedInvestments.filter(t =>
                isCashInvestment(t) && t.investment_date <= yearEnd && remainingCost(t, yearEnd) > 0.00001
            );
            const computedTotalInvestment = heldNonCash.reduce((sum, t) => sum + remainingCost(t, yearEnd), 0);
            const computedPortfolioValue =
                heldNonCash.reduce((sum, t) => sum + remainingValue(t, yearEnd), 0) +
                heldCash.reduce((sum, t) => sum + remainingValue(t, yearEnd), 0);

            const snapshot = yearlySnapshots.find(s => s.year === year);
            let portfolioValue; let totalInvestment; let isLocked = false;
            if (snapshot) {
                portfolioValue = Number(snapshot.portfolio_value);
                totalInvestment = snapshot.total_investment != null ? Number(snapshot.total_investment) : computedTotalInvestment;
                isLocked = true;
            } else {
                portfolioValue = computedPortfolioValue;
                totalInvestment = computedTotalInvestment;
            }

            const totalGainLoss = portfolioValue - totalInvestment;
            const annualGainLoss = (portfolioValue - lastYearPortfolioValue) - newInvestment;
            const beginningOfYearValue = lastYearPortfolioValue + newInvestment;
            const annualReturnPercent = beginningOfYearValue > 0 ? (annualGainLoss / beginningOfYearValue) * 100 : 0;
            yearlyData[year] = { newInvestment, totalInvestment, portfolioValue, totalGainLoss, annualGainLoss, annualReturnPercent, isLocked };
            lastYearPortfolioValue = portfolioValue;
        }
        let tableHTML = `<thead><tr><th>ปี</th><th>เงินลงทุนใหม่</th><th>เงินลงทุนสะสม</th><th>มูลค่าพอร์ตสิ้นปี</th><th>กำไร/ขาดทุนสะสม</th><th>กำไร/ขาดทุนปีนี้</th><th>% ผลตอบแทน</th><th>จัดการ</th></tr></thead><tbody>`;
        Object.keys(yearlyData).sort((a,b) => Number(b) - Number(a)).forEach(year => {
            const data = yearlyData[year];
            tableHTML += `<tr>
                <td data-label="ปี" style="font-weight: 500;">${parseInt(year) + 543}</td>
                <td data-label="เงินลงทุนใหม่">${formatAbbreviatedMoney(data.newInvestment)}</td>
                <td data-label="เงินลงทุนสะสม">${formatAbbreviatedMoney(data.totalInvestment)}</td>
                <td data-label="มูลค่าพอร์ตสิ้นปี" style="${data.isLocked ? 'font-weight:bold; color:var(--primary-color);' : ''}">
                    ${formatAbbreviatedMoney(data.portfolioValue)}
                </td>
                <td data-label="กำไร/ขาดทุนสะสม" class="${data.totalGainLoss >= 0 ? 'positive' : 'negative'}">${formatAbbreviatedMoney(data.totalGainLoss)} <span class="cum-pct">${data.totalInvestment > 0 ? (data.totalGainLoss / data.totalInvestment * 100).toFixed(2) : '0.00'}%</span></td>
                <td data-label="กำไร/ขาดทุนปีนี้" class="${data.annualGainLoss >= 0 ? 'positive' : 'negative'}">${formatAbbreviatedMoney(data.annualGainLoss)} <span class="yr-pct ${data.annualReturnPercent >= 0 ? 'positive' : 'negative'}">${data.annualReturnPercent.toFixed(2)}%</span></td>
                <td data-label="% ผลตอบแทน" class="${data.annualReturnPercent >= 0 ? 'positive' : 'negative'}">${data.annualReturnPercent.toFixed(2)}%</td>
                <td data-label="จัดการ">
                    <span class="snap-act"><button class="btn-small btn-secondary" onclick="saveSnapshot(${year}, ${data.totalInvestment})">${data.isLocked ? 'แก้ไข' : 'บันทึกสิ้นปี'}</button>${data.isLocked ? '<span class="snap-lock" title="บันทึกค่าสิ้นปีแล้ว (ล็อกไว้)">🔒</span>' : ''}</span>
                </td>
            </tr>`;
        });
        tableHTML += `</tbody>`; tableEl.innerHTML = tableHTML;
    };
    
