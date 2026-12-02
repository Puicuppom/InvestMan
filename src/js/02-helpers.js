    // ลงทุนแมน · ฟังก์ชันช่วย: รูปแบบเงิน · ต้นทุนคงเหลือ · เงินสด (FIFO)
    // --- HELPER FUNCTIONS ---
    const formatMoney = (number) => Number(number).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const formatAbbreviatedMoney = (number) => {
        if (Math.abs(number) < 1.0e+6) {
            return formatMoney(number);
        }
        const suffixes = ["", "K", "M", "B", "T"];
        const suffixNum = Math.floor(Math.log10(Math.abs(number)) / 3);
        let shortValue = (number / Math.pow(1000, suffixNum)).toFixed(2);
        return shortValue + suffixes[suffixNum];
    };
    const formatNumberInput = (value) => value ? parseFloat(String(value).replace(/,/g, '')).toLocaleString('en-US') : '';
    const unformatNumberInput = (value) => value.replace(/,/g, '');
    const escapeHtml = (str) => String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const onInputNumberFormat = (event) => {
        const input = event.target;
        const value = input.value;
        const numericValue = value.replace(/[^\d]/g, '');
        input.value = numericValue ? Number(numericValue).toLocaleString('en-US') : '';
    };
    const isCashInvestment = (inv) => inv.asset_type === CASH_ASSET_TYPE;
    const holdingKey = (inv) => `${inv.asset_type}|||${inv.asset_name}`;
    const parseHoldingKey = (key) => {
        const idx = key.indexOf('|||');
        return { asset_type: key.slice(0, idx), asset_name: key.slice(idx + 3) };
    };
    const soldCostAsOf = (investmentId, asOfDate = null) => allSales
        .filter(s => Number(s.investment_id) === Number(investmentId) && (asOfDate === null || s.sold_date <= asOfDate))
        .reduce((sum, s) => sum + Number(s.cost_basis), 0);
    const remainingCost = (inv, asOfDate = null) => Math.max(0, Number(inv.amount) - soldCostAsOf(inv.id, asOfDate));
    const remainingValue = (inv, asOfDate = null) => {
        const cost = Number(inv.amount);
        if (cost <= 0) return 0;
        const rem = remainingCost(inv, asOfDate);
        if (rem <= 0) return 0;
        if (isCashInvestment(inv)) return rem;
        return Number(inv.current_value) * (rem / cost);
    };
    const toYearEndDate = (year) => `${year}-12-31`;
    const getCashBalance = () => allInvestments
        .filter(isCashInvestment)
        .reduce((sum, inv) => sum + remainingCost(inv), 0);
    const updateCashBalanceHint = () => {
        const bal = getCashBalance();
        cashBalanceHintEl.textContent = bal > 0 ? `(คงเหลือ ฿${formatMoney(bal)})` : '(ยังไม่มีเงินสด)';
        if (bal <= 0) useCashCheckbox.checked = false;
    };
    const buildFifoCashSaleRows = (userId, amount, soldDate) => {
        const lots = allInvestments
            .filter(inv => isCashInvestment(inv) && remainingCost(inv) > 0.00001)
            .sort((a, b) => new Date(a.investment_date).getTime() - new Date(b.investment_date).getTime() || a.id - b.id);
        const total = lots.reduce((sum, inv) => sum + remainingCost(inv), 0);
        if (amount > total + 0.01) {
            throw new Error(`เงินสดไม่พอ (คงเหลือ ฿${formatMoney(total)})`);
        }
        let left = amount;
        const saleRows = [];
        for (const lot of lots) {
            if (left <= 0.00001) break;
            const rem = remainingCost(lot);
            const take = Math.min(rem, left);
            saleRows.push({
                user_id: userId,
                investment_id: lot.id,
                sold_date: soldDate,
                cost_basis: Math.round(take * 100) / 100,
                proceeds: Math.round(take * 100) / 100
            });
            left -= take;
        }
        if (saleRows.length) {
            const costSum = saleRows.reduce((s, r) => s + r.cost_basis, 0);
            const diff = Math.round((amount - costSum) * 100) / 100;
            saleRows[saleRows.length - 1].cost_basis = Math.round((saleRows[saleRows.length - 1].cost_basis + diff) * 100) / 100;
            saleRows[saleRows.length - 1].proceeds = saleRows[saleRows.length - 1].cost_basis;
        }
        return saleRows;
    };
    const consumeCash = async (userId, amount, soldDate) => {
        const saleRows = buildFifoCashSaleRows(userId, amount, soldDate);
        if (!saleRows.length) return;
        const { error } = await db.from('investment_sales').insert(saleRows);
        if (error) throw error;
    };
    const typeSortIndex = (typeName) => {
        const idx = allAssetTypes.findIndex(t => t.name === typeName);
        return idx === -1 ? 9999 : idx;
    };

