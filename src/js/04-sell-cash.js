    // ลงทุนแมน · ขายสินทรัพย์ · ใช้เงินสด
    const getOpenHoldings = () => {
        const map = new Map();
        allInvestments.filter(inv => !isCashInvestment(inv)).forEach(inv => {
            const remCost = remainingCost(inv);
            if (remCost <= 0.00001) return;
            const key = holdingKey(inv);
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    asset_type: inv.asset_type,
                    asset_name: inv.asset_name,
                    remainingCost: 0,
                    remainingValue: 0
                });
            }
            const row = map.get(key);
            row.remainingCost += remCost;
            row.remainingValue += remainingValue(inv);
        });
        return [...map.values()].sort((a, b) =>
            a.asset_type.localeCompare(b.asset_type, 'th') || a.asset_name.localeCompare(b.asset_name, 'th')
        );
    };

    const updateSellHoldingInfo = () => {
        const key = sellHoldingEl.value;
        if (!key) {
            sellHoldingInfoEl.value = '';
            sellCostEl.value = '';
            sellProceedsEl.value = '';
            return;
        }
        const holding = getOpenHoldings().find(h => h.key === key);
        if (!holding) {
            sellHoldingInfoEl.value = '';
            return;
        }
        sellHoldingInfoEl.value = `ต้นทุน ฿${formatMoney(holding.remainingCost)} | มูลค่า ฿${formatMoney(holding.remainingValue)}`;
        sellCostEl.value = holding.remainingCost.toFixed(2);
        sellCostEl.max = holding.remainingCost.toFixed(2);
        sellProceedsEl.value = holding.remainingValue.toFixed(2);
    };

    const openSellModal = (preselectKey = null) => {
        const holdings = getOpenHoldings();
        if (!holdings.length) {
            alert('ไม่มีสินทรัพย์ที่ถืออยู่ให้ขาย');
            return;
        }
        sellHoldingEl.innerHTML = holdings.map(h =>
            `<option value="${escapeHtml(h.key)}">${escapeHtml(h.asset_type)} — ${escapeHtml(h.asset_name)}</option>`
        ).join('');
        if (preselectKey && holdings.some(h => h.key === preselectKey)) sellHoldingEl.value = preselectKey;
        sellDateEl.valueAsDate = new Date();
        sellKeepCashEl.checked = true;
        updateSellHoldingInfo();
        sellModalContainer.classList.remove('hidden');
    };

    window.openSellModalForHolding = (assetType, assetName) => {
        openSellModal(`${assetType}|||${assetName}`);
    };

    const ensureCashAssetType = async (userId) => {
        const exists = allAssetTypes.some(t => t.name === CASH_ASSET_TYPE);
        if (exists) return;
        const { error } = await db.from('asset_types').insert({
            user_id: userId,
            name: CASH_ASSET_TYPE,
            sort_order: allAssetTypes.length
        });
        if (error && !String(error.message || '').includes('duplicate')) throw error;
        await fetchAssetTypes();
        populateTypeSelects();
    };

    const handleSell = async (e) => {
        e.preventDefault();
        const key = sellHoldingEl.value;
        const costToSell = parseFloat(sellCostEl.value);
        const proceeds = parseFloat(sellProceedsEl.value);
        const soldDate = sellDateEl.value;
        if (!key || !soldDate || !(costToSell > 0) || isNaN(proceeds) || proceeds < 0) {
            alert('กรุณากรอกข้อมูลการขายให้ครบถ้วน');
            return;
        }
        const { asset_type, asset_name } = parseHoldingKey(key);
        const lots = allInvestments
            .filter(inv => inv.asset_type === asset_type && inv.asset_name === asset_name && remainingCost(inv) > 0.00001)
            .sort((a, b) => new Date(a.investment_date).getTime() - new Date(b.investment_date).getTime() || a.id - b.id);
        const totalRemaining = lots.reduce((sum, inv) => sum + remainingCost(inv), 0);
        if (costToSell > totalRemaining + 0.01) {
            alert(`ขายได้ไม่เกินต้นทุนคงเหลือ ฿${formatMoney(totalRemaining)}`);
            return;
        }

        try {
            const { data: { user } } = await db.auth.getUser();
            let left = costToSell;
            const saleRows = [];
            for (const lot of lots) {
                if (left <= 0.00001) break;
                const rem = remainingCost(lot);
                const take = Math.min(rem, left);
                const lotProceeds = costToSell > 0 ? proceeds * (take / costToSell) : 0;
                saleRows.push({
                    user_id: user.id,
                    investment_id: lot.id,
                    sold_date: soldDate,
                    cost_basis: Math.round(take * 100) / 100,
                    proceeds: Math.round(lotProceeds * 100) / 100
                });
                left -= take;
            }
            // Fix rounding so sum cost matches and sum proceeds matches
            if (saleRows.length) {
                const costSum = saleRows.reduce((s, r) => s + r.cost_basis, 0);
                const procSum = saleRows.reduce((s, r) => s + r.proceeds, 0);
                saleRows[saleRows.length - 1].cost_basis = Math.round((saleRows[saleRows.length - 1].cost_basis + (costToSell - costSum)) * 100) / 100;
                saleRows[saleRows.length - 1].proceeds = Math.round((saleRows[saleRows.length - 1].proceeds + (proceeds - procSum)) * 100) / 100;
            }

            const { error: saleError } = await db.from('investment_sales').insert(saleRows);
            if (saleError) throw saleError;

            if (sellKeepCashEl.checked && proceeds > 0) {
                await ensureCashAssetType(user.id);
                const { error: cashError } = await db.from('investments').insert({
                    user_id: user.id,
                    asset_type: CASH_ASSET_TYPE,
                    asset_name: CASH_ASSET_NAME,
                    amount: proceeds,
                    current_value: proceeds,
                    investment_date: soldDate
                });
                if (cashError) throw cashError;
            }

            sellModalContainer.classList.add('hidden');
            await fetchAllInvestments();
            alert('บันทึกการขายแบบ FIFO เรียบร้อย');
        } catch (error) {
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };

    const openSpendCashModal = () => {
        const bal = getCashBalance();
        if (bal <= 0) {
            alert('ยังไม่มีเงินสดในพอร์ต');
            return;
        }
        document.getElementById('spend-cash-balance').value = `฿${formatMoney(bal)}`;
        document.getElementById('spend-cash-amount').value = '';
        document.getElementById('spend-cash-amount').max = bal.toFixed(2);
        document.getElementById('spend-cash-date').valueAsDate = new Date();
        document.getElementById('spend-cash-note').value = '';
        spendCashModal.classList.remove('hidden');
    };

    const handleSpendCash = async (e) => {
        e.preventDefault();
        const amount = parseFloat(document.getElementById('spend-cash-amount').value);
        const spendDate = document.getElementById('spend-cash-date').value;
        const note = document.getElementById('spend-cash-note').value.trim();
        if (!(amount > 0) || !spendDate) {
            alert('กรุณากรอกข้อมูลให้ครบ');
            return;
        }
        const bal = getCashBalance();
        if (amount > bal + 0.01) {
            alert(`ถอนได้ไม่เกิน ฿${formatMoney(bal)}`);
            return;
        }
        const confirmMsg = note
            ? `ถอนเงินสด ฿${formatMoney(amount)}\nหมายเหตุ: ${note}`
            : `ถอนเงินสด ฿${formatMoney(amount)} ออกจากพอร์ต?`;
        if (!confirm(confirmMsg)) return;
        try {
            const { data: { user } } = await db.auth.getUser();
            await consumeCash(user.id, amount, spendDate);
            spendCashModal.classList.add('hidden');
            await fetchAllInvestments();
            alert('ถอนเงินสดเรียบร้อย');
        } catch (error) {
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };

