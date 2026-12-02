    // ลงทุนแมน · เริ่มแอป · ผูกปุ่ม/ฟอร์ม
    const initializeApp = async () => {
        const { data: { session } } = await db.auth.getSession();
        if (session) {
            authContainer.classList.add('hidden'); appContainer.classList.remove('hidden');
            userEmailDisplay.textContent = session.user.email;
            investmentDateEl.valueAsDate = new Date();
            await fetchAllInvestments();
            await ensureDefaultAssetTypes();
            setupFilters(); renderUI(); 
            ipSync();
        } else { authContainer.classList.remove('hidden'); appContainer.classList.add('hidden'); }
        loadRetirementDataFromLocalStorage();
    };
    db.auth.onAuthStateChange((event, session) => { if (event === 'SIGNED_IN') initializeApp(); else if (event === 'SIGNED_OUT') location.reload(); });
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('ip-sync-btn').addEventListener('click', () => ipSync(true));
    document.getElementById('ip-settings-btn').addEventListener('click', ipOpenSettings);
    document.getElementById('ip-close-btn').addEventListener('click', () => document.getElementById('ip-modal-container').classList.add('hidden'));
    document.getElementById('ip-save-btn').addEventListener('click', ipSaveSettings);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
    document.getElementById('investment-form').addEventListener('submit', addInvestment);
    document.getElementById('update-value-form').addEventListener('submit', handleBulkUpdateValue);
    document.getElementById('edit-investment-form').addEventListener('submit', handleEditInvestment);
    document.getElementById('manage-asset-types-btn').addEventListener('click', openManageAssetTypesModal);
    document.getElementById('close-manage-asset-types-btn').addEventListener('click', closeManageAssetTypesModal);
    document.getElementById('add-asset-type-btn').addEventListener('click', addAssetType);
    newAssetTypeNameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addAssetType(); } });
    assetTypesListEl.addEventListener('click', (e) => {
        const btn = /** @type {Element} */ (e.target).closest('button[data-action]');
        if (!btn || btn.disabled) return;
        const { action, id, name } = btn.dataset;
        if (action === 'rename') renameAssetType(id, name);
        else if (action === 'delete') deleteAssetType(id, name);
        else if (action === 'up') moveAssetType(id, -1);
        else if (action === 'down') moveAssetType(id, 1);
    });
    manageAssetTypesModal.addEventListener('click', (e) => {
        if (e.target === manageAssetTypesModal) closeManageAssetTypesModal();
    });
    document.getElementById('open-sell-modal-btn').addEventListener('click', () => openSellModal());
    document.getElementById('open-spend-cash-btn').addEventListener('click', openSpendCashModal);
    document.getElementById('close-sell-modal-btn').addEventListener('click', () => sellModalContainer.classList.add('hidden'));
    document.getElementById('close-spend-cash-btn').addEventListener('click', () => spendCashModal.classList.add('hidden'));
    document.getElementById('sell-form').addEventListener('submit', handleSell);
    document.getElementById('spend-cash-form').addEventListener('submit', handleSpendCash);
    sellHoldingEl.addEventListener('change', updateSellHoldingInfo);
    sellModalContainer.addEventListener('click', (e) => {
        if (e.target === sellModalContainer) sellModalContainer.classList.add('hidden');
    });
    spendCashModal.addEventListener('click', (e) => {
        if (e.target === spendCashModal) spendCashModal.classList.add('hidden');
    });
    useCashCheckbox.addEventListener('change', () => {
        if (useCashCheckbox.checked && getCashBalance() <= 0) {
            useCashCheckbox.checked = false;
            alert('ยังไม่มีเงินสดในพอร์ต — ขายสินทรัพย์และเลือกถือเป็นเงินสดก่อน');
        }
    });
    retirementForm.addEventListener('submit', calculateRetirement);
    retirementResetButton.addEventListener('click', resetAllData);
    retirementInitialInvestmentEl.addEventListener('input', onInputNumberFormat);
    retirementMonthlyInvestmentEl.addEventListener('input', onInputNumberFormat);
    filterMonthEl.addEventListener('change', renderUI);
    filterYearEl.addEventListener('change', renderUI);
    initializeApp();
