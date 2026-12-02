    // ลงทุนแมน · เข้าสู่ระบบ · โหลด/เพิ่ม/แก้/ลบรายการ · อัปเดตมูลค่าทั้งประเภท
    // --- MAIN APP LOGIC ---
    const handleLogin = async (e) => { e.preventDefault(); const email = document.getElementById('login-email').value; const password = document.getElementById('login-password').value; const { error } = await db.auth.signInWithPassword({ email, password }); if (error) alert(error.message); };
    const handleLogout = async () => { const { error } = await db.auth.signOut(); if (error) console.error("Logout Error:", error); };
    const fetchAllInvestments = async () => { 
    try { 
        const { data: { user } } = await db.auth.getUser(); 
        const { data, error } = await db.from('investments').select('*').order('investment_date', { ascending: false }); 
        if (error) throw error; 
        allInvestments = data; 
        const { data: sales, error: salesErr } = await db.from('investment_sales').select('*').eq('user_id', user.id);
        if (salesErr) throw salesErr;
        allSales = sales || [];
        const { data: snaps, error: err2 } = await db.from('yearly_snapshots').select('*').eq('user_id', user.id);
        if (!err2) yearlySnapshots = snaps;
        populateAssetNameDatalist(allInvestments); 
        updateCashBalanceHint();
        renderUI(); 
    } catch (error) { console.error('Error:', error); } 
};
    const addInvestment = async (e) => {
        e.preventDefault();
        try {
            const { data: { user } } = await db.auth.getUser();
            const amount = +document.getElementById('amount').value;
            const assetType = document.getElementById('asset_type').value;
            const assetName = document.getElementById('asset_name').value;
            const investmentDate = investmentDateEl.value;
            const useCash = useCashCheckbox.checked;

            if (!(amount > 0)) { alert('กรุณากรอกจำนวนเงินที่ถูกต้อง'); return; }
            if (useCash && assetType === CASH_ASSET_TYPE) {
                alert('ไม่สามารถใช้เงินสดซื้อประเภทเงินสดได้');
                return;
            }
            if (useCash) {
                const bal = getCashBalance();
                if (amount > bal + 0.01) {
                    alert(`เงินสดไม่พอ (คงเหลือ ฿${formatMoney(bal)})`);
                    return;
                }
            }

            const newInvestment = {
                user_id: user.id,
                asset_type: assetType,
                asset_name: assetName,
                amount,
                current_value: amount,
                investment_date: investmentDate,
                funded_from_cash: useCash
            };
            const { error } = await db.from('investments').insert(newInvestment);
            if (error) throw error;

            if (useCash) {
                await consumeCash(user.id, amount, investmentDate);
            }

            await fetchAllInvestments();
            document.getElementById('investment-form').reset();
            investmentDateEl.valueAsDate = new Date();
            populateTypeSelects();
            updateCashBalanceHint();
        } catch (error) {
            console.error('Error adding investment:', error);
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };
    const removeInvestment = async (id) => {
        const hasSales = allSales.some(s => Number(s.investment_id) === Number(id));
        const msg = hasSales
            ? 'รายการนี้มีประวัติการขาย — การลบจะลบประวัติขายด้วยและอาจกระทบวิเคราะห์รายปี ต้องการลบจริงหรือไม่?\n\nแนะนำให้ใช้ปุ่มขาย (FIFO) แทน'
            : 'คุณแน่ใจว่าต้องการลบรายการนี้?\n\nถ้าเป็นการขาย แนะนำใช้ปุ่มขาย (FIFO) เพื่อไม่ให้มูลค่าสิ้นปีที่ล็อกไว้เพี้ยน';
        if (!confirm(msg)) return;
        try {
            const { error } = await db.from('investments').delete().eq('id', id);
            if (error) throw error;
            await fetchAllInvestments();
        } catch (error) {
            console.error('Error deleting investment:', error);
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };
    
    const handleEditInvestment = async (e) => {
        e.preventDefault();
        const id = document.getElementById('edit-investment-id').value;
        const updatedInvestment = {
            asset_type: document.getElementById('edit-asset-type').value,
            asset_name: document.getElementById('edit-asset-name').value,
            amount: +document.getElementById('edit-amount').value,
            current_value: +document.getElementById('edit-current-value').value,
            investment_date: document.getElementById('edit-investment-date').value
        };
        try {
            const { error } = await db.from('investments').update(updatedInvestment).eq('id', id);
            if (error) throw error;
            editInvestmentModalContainer.classList.add('hidden');
            await fetchAllInvestments();
        } catch (error) { alert('เกิดข้อผิดพลาด: ' + error.message); }
    };
    
    window.openEditModal = (id) => {
        const investment = allInvestments.find(inv => inv.id === id);
        if (!investment) return;
        populateTypeSelects(null, investment.asset_type);
        document.getElementById('edit-investment-id').value = investment.id;
        document.getElementById('edit-asset-type').value = investment.asset_type;
        document.getElementById('edit-asset-name').value = investment.asset_name;
        document.getElementById('edit-amount').value = investment.amount;
        document.getElementById('edit-current-value').value = investment.current_value;
        document.getElementById('edit-investment-date').value = investment.investment_date;
        editInvestmentModalContainer.classList.remove('hidden');
    };

    const populateAssetNameDatalist = (investments) => {
        const assetNames = [...new Set(investments.map(inv => inv.asset_name))];
        const datalist = document.getElementById('asset-names-list');
        datalist.innerHTML = ''; 
        assetNames.forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            datalist.appendChild(option);
        });
    };

    window.openUpdateValueModal = (assetType) => {
        const investmentsForType = allInvestments.filter(inv => inv.asset_type === assetType && remainingCost(inv) > 0.00001);
        const totalInvestment = investmentsForType.reduce((sum, inv) => sum + remainingCost(inv), 0);
        const currentTotalValue = investmentsForType.reduce((sum, inv) => sum + remainingValue(inv), 0);
        document.getElementById('update-value-title').innerText = `อัปเดตมูลค่ารวม: ${assetType}`;
        document.getElementById('update-asset-type').value = assetType;
        document.getElementById('update-total-investment').value = formatMoney(totalInvestment);
        document.getElementById('update-current-total-value').value = formatMoney(currentTotalValue);
        document.getElementById('new-total-value').value = currentTotalValue.toFixed(2);
        updateValueModalContainer.classList.remove('hidden');
    };

    const handleBulkUpdateValue = async (e) => {
        e.preventDefault();
        const assetType = document.getElementById('update-asset-type').value;
        const newTotalValue = parseFloat(document.getElementById('new-total-value').value);
        if (isNaN(newTotalValue) || newTotalValue < 0) { alert('กรุณากรอกมูลค่าที่ถูกต้อง'); return; }
        const firstError = await applyTypeTotal(assetType, newTotalValue);
        if (firstError) { alert('เกิดข้อผิดพลาด: ' + firstError.message); }
        else { updateValueModalContainer.classList.add('hidden'); await fetchAllInvestments(); }
    };

    /* กระจายมูลค่ารวมใหม่ของประเภทหนึ่งให้แต่ละรายการตามสัดส่วนต้นทุนที่เหลือ (ใช้ทั้งกรอกเอง และอัปเดตจาก InvestPui) */
    const applyTypeTotal = async (assetType, newTotalValue) => {
        const investmentsForType = allInvestments.filter(inv => inv.asset_type === assetType && remainingCost(inv) > 0.00001);
        const totalRemainingCost = investmentsForType.reduce((sum, inv) => sum + remainingCost(inv), 0);
        let updatePromises;
        if (totalRemainingCost > 0) {
            updatePromises = investmentsForType.map(inv => {
                const rem = remainingCost(inv);
                const targetRemainingValue = newTotalValue * (rem / totalRemainingCost);
                const orig = Number(inv.amount);
                const newCurrentValue = rem > 0 ? targetRemainingValue * (orig / rem) : 0;
                return db.from('investments').update({ current_value: newCurrentValue }).eq('id', inv.id);
            });
        } else { return { message: 'ประเภทนี้ยังไม่มีรายการลงทุนที่ถืออยู่' }; }
        const results = await Promise.all(updatePromises);
        return results.find(res => res.error)?.error || null;
    };

