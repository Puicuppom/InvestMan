    // ลงทุนแมน · ประเภทสินทรัพย์: โหลด · เพิ่ม · เปลี่ยนชื่อ · ลบ · เรียง
    // --- ASSET TYPES ---
    const fetchAssetTypes = async () => {
        const { data, error } = await db.from('asset_types')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true });
        if (error) throw error;
        allAssetTypes = data || [];
        return allAssetTypes;
    };

    const ensureDefaultAssetTypes = async () => {
        const { data: { user } } = await db.auth.getUser();
        if (!user) return;

        await fetchAssetTypes();
        const existingNames = new Set(allAssetTypes.map(t => t.name));
        const namesFromInvestments = [...new Set(allInvestments.map(inv => inv.asset_type).filter(Boolean))];
        const namesToSeed = [...new Set([...DEFAULT_ASSET_TYPES, ...namesFromInvestments])]
            .filter(name => !existingNames.has(name));

        if (namesToSeed.length === 0) {
            populateTypeSelects();
            updateCashBalanceHint();
            return;
        }

        const rows = namesToSeed.map((name, index) => ({
            user_id: user.id,
            name,
            sort_order: allAssetTypes.length + index
        }));
        const { error } = await db.from('asset_types').insert(rows);
        if (error) throw error;
        await fetchAssetTypes();
        populateTypeSelects();
        updateCashBalanceHint();
    };

    const populateTypeSelects = (selectedAdd = null, selectedEdit = null) => {
        const addSelect = document.getElementById('asset_type');
        const editSelect = document.getElementById('edit-asset-type');
        const prevAdd = selectedAdd ?? addSelect.value;
        const prevEdit = selectedEdit ?? editSelect.value;

        const optionsHtml = allAssetTypes.length
            ? allAssetTypes.map(t => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('')
            : '<option value="" disabled selected>ยังไม่มีประเภท — กดจัดการประเภท</option>';

        addSelect.innerHTML = optionsHtml;
        editSelect.innerHTML = optionsHtml;

        if (prevAdd && [...addSelect.options].some(o => o.value === prevAdd)) addSelect.value = prevAdd;
        if (prevEdit && [...editSelect.options].some(o => o.value === prevEdit)) editSelect.value = prevEdit;
    };

    const renderAssetTypesList = () => {
        if (!allAssetTypes.length) {
            assetTypesListEl.innerHTML = '<p class="form-info" style="text-align:center;">ยังไม่มีประเภทสินทรัพย์</p>';
            return;
        }
        assetTypesListEl.innerHTML = allAssetTypes.map((t, index) => {
            const inUse = allInvestments.some(inv => inv.asset_type === t.name);
            return `<div class="asset-type-item" data-id="${t.id}">
                <span class="asset-type-item-name">${escapeHtml(t.name)}${inUse ? ' <span class="form-info">(มีรายการ)</span>' : ''}</span>
                <div class="asset-type-item-actions">
                    <button type="button" class="btn-small-secondary" data-action="up" data-id="${t.id}" ${index === 0 ? 'disabled' : ''} title="เลื่อนขึ้น">▲</button>
                    <button type="button" class="btn-small-secondary" data-action="down" data-id="${t.id}" ${index === allAssetTypes.length - 1 ? 'disabled' : ''} title="เลื่อนลง">▼</button>
                    <button type="button" class="btn-small-secondary" data-action="rename" data-id="${t.id}" data-name="${escapeHtml(t.name)}">เปลี่ยนชื่อ</button>
                    <button type="button" class="btn-small-danger" data-action="delete" data-id="${t.id}" data-name="${escapeHtml(t.name)}">ลบ</button>
                </div>
            </div>`;
        }).join('');
    };

    const openManageAssetTypesModal = () => {
        renderAssetTypesList();
        newAssetTypeNameEl.value = '';
        manageAssetTypesModal.classList.remove('hidden');
    };

    const closeManageAssetTypesModal = () => {
        manageAssetTypesModal.classList.add('hidden');
    };

    const addAssetType = async () => {
        const name = newAssetTypeNameEl.value.trim();
        if (!name) { alert('กรุณากรอกชื่อประเภท'); return; }
        if (allAssetTypes.some(t => t.name === name)) { alert('มีประเภทนี้อยู่แล้ว'); return; }
        try {
            const { data: { user } } = await db.auth.getUser();
            const { error } = await db.from('asset_types').insert({
                user_id: user.id,
                name,
                sort_order: allAssetTypes.length
            });
            if (error) throw error;
            newAssetTypeNameEl.value = '';
            await fetchAssetTypes();
            populateTypeSelects(name);
            renderAssetTypesList();
        } catch (error) {
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };

    const renameAssetType = async (id, oldName) => {
        const newName = prompt('ชื่อประเภทใหม่:', oldName);
        if (newName === null) return;
        const trimmed = newName.trim();
        if (!trimmed) { alert('ชื่อประเภทต้องไม่ว่าง'); return; }
        if (trimmed === oldName) return;
        if (allAssetTypes.some(t => t.name === trimmed && t.id !== id)) {
            alert('มีประเภทนี้อยู่แล้ว');
            return;
        }
        try {
            const { data: { user } } = await db.auth.getUser();
            const { error: typeError } = await db.from('asset_types').update({ name: trimmed }).eq('id', id);
            if (typeError) throw typeError;
            const { error: invError } = await db.from('investments')
                .update({ asset_type: trimmed })
                .eq('user_id', user.id)
                .eq('asset_type', oldName);
            if (invError) throw invError;
            await fetchAssetTypes();
            populateTypeSelects(
                document.getElementById('asset_type').value === oldName ? trimmed : null,
                document.getElementById('edit-asset-type').value === oldName ? trimmed : null
            );
            await fetchAllInvestments();
            renderAssetTypesList();
        } catch (error) {
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };

    const deleteAssetType = async (id, name) => {
        const inUse = allInvestments.some(inv => inv.asset_type === name);
        if (inUse) {
            alert('ไม่สามารถลบได้ เพราะยังมีรายการลงทุนที่ใช้ประเภทนี้ — ย้ายหรือเปลี่ยนชื่อรายการก่อน');
            return;
        }
        if (!confirm(`ลบประเภท "${name}" ?`)) return;
        try {
            const { error } = await db.from('asset_types').delete().eq('id', id);
            if (error) throw error;
            await fetchAssetTypes();
            populateTypeSelects();
            renderAssetTypesList();
        } catch (error) {
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };

    const moveAssetType = async (id, direction) => {
        const idx = allAssetTypes.findIndex(t => t.id === id);
        const swapIdx = idx + direction;
        if (idx < 0 || swapIdx < 0 || swapIdx >= allAssetTypes.length) return;
        const reordered = [...allAssetTypes];
        const [item] = reordered.splice(idx, 1);
        reordered.splice(swapIdx, 0, item);
        try {
            const updates = reordered.map((t, i) =>
                db.from('asset_types').update({ sort_order: i }).eq('id', t.id)
            );
            const results = await Promise.all(updates);
            const firstError = results.find(r => r.error)?.error;
            if (firstError) throw firstError;
            await fetchAssetTypes();
            populateTypeSelects();
            renderAssetTypesList();
            renderUI();
        } catch (error) {
            alert('เกิดข้อผิดพลาด: ' + error.message);
        }
    };

