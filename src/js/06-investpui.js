    // ลงทุนแมน · เชื่อม InvestPui: ดึงยอดพอร์ต · บันทึกเงินเติม · ตั้งค่า
    /* ── เชื่อม InvestPui: ดึงมูลค่าพอร์ต (ราคาสด, บาท) มาอัปเดตมูลค่าปัจจุบันของแต่ละประเภท ── */
    const IP_KEY = 'investpuiLink:v1';
    const IP_DEFAULT_URL = 'https://stock-invest-eight.vercel.app';
    const ipLoad = () => { try { return JSON.parse(localStorage.getItem(IP_KEY) || 'null') || {}; } catch { return {}; } };
    const ipSave = (cfg) => { try { localStorage.setItem(IP_KEY, JSON.stringify(cfg)); } catch { /* ignore */ } };
    let ipLastSummary = null;
    const ipStatus = (html) => { const el = document.getElementById('ip-status'); if (el) el.innerHTML = html; };
    const ipFetchSummary = async (url) => {
        // InvestPui ตรวจสิทธิ์ด้วยโทเคนล็อกอิน (บัญชี Supabase เดียวกัน) → ส่งไปกับคำขอ
        const token = (await db.auth.getSession()).data.session?.access_token;
        const res = await fetch(`${(url || IP_DEFAULT_URL).replace(/\/+$/, '')}/api/portfolio-summary`, { cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        return json;
    };
    /* ค่าเริ่มต้น: พอร์ตดอลลาร์ → หุ้นต่างประเทศ · พอร์ตกองทุน (บาท) → กองทุนรวม (ถ้ามีประเภทนั้น) */
    const ipDefaultMap = (summary) => {
        const types = allAssetTypes.map(t => t.name);
        const pick = (name) => types.includes(name) ? name : '';
        return Object.fromEntries((summary.portfolios || []).map(p => [p.id, p.cur === 'THB' ? pick('กองทุนรวม') : pick('หุ้นต่างประเทศ')]));
    };
    /* เงินที่เติมใน InvestPui (บาท) → บันทึกเป็นรายการลงทุนอัตโนมัติ
     * ชื่อรายการ: ตั้งเองได้ต่อพอร์ต · ค่าเริ่มต้น = ชื่อล่าสุดที่เคยบันทึกในประเภทนั้น (เช่น DIME)
     * กันซ้ำ: ดึงรายการล่าสุดจากฐานข้อมูลก่อนเสมอ แล้วนับ (วันที่ + จำนวน) เทียบกับรายการเติมเงิน
     * รายการชื่อเก่า "InvestPui · พอร์ต" → เปลี่ยนเป็นชื่อใหม่ · ที่เกินจำนวนเติมจริง (ซ้ำ) → ลบ */
    const IP_LEGACY = (pf) => `InvestPui · ${pf}`;
    // ทุกพอร์ตใช้ชื่อ DIME (โบรกที่ใช้) · ตั้งชื่ออื่นต่อพอร์ตได้ในหน้าตั้งค่า
    const IP_DEFAULT_NAME = 'DIME';
    const ipDefaultName = () => IP_DEFAULT_NAME;
    // รายการที่ลงทุนแมนสร้างจาก InvestPui เริ่มวันนี้ → ลบ/แก้ได้เฉพาะช่วงนี้ (ไม่แตะรายการเก่าที่บันทึกเอง)
    const IP_SINCE = '2026-12-01';
    /* บันทึกครั้งเดียวต่อรายการเติม: จำรหัสรายการที่บันทึกแล้วไว้ในบัญชีผู้ใช้ (ใช้ได้ทุกเครื่อง)
     * → ลบเองในลงทุนแมนแล้วจะไม่กลับมาอีก · ยกเลิก/ถอนคืนใน InvestPui → ลบรายการนั้นที่นี่ */
    const ipImportDeposits = async (summary, map, cfg) => {
        const { data: { user } } = await db.auth.getUser();
        if (!user) return 0;
        const meta = user.user_metadata || {};
        const boot = !meta.ipImported; // ครั้งแรก: นับว่าที่มีอยู่ตอนนี้บันทึกแล้ว (ที่ลบเองไปก่อนหน้า ไม่เพิ่มกลับ)
        const imported = { ...(meta.ipImported || {}) };
        const bangkokDate = (t) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
        const key = (date, amt) => `${date}|${Math.round(Number(amt) * 100)}`;
        const live = new Map();
        for (const p of summary.portfolios || []) {
            const type = map[p.id];
            if (!type) continue;
            const name = (cfg.names && cfg.names[p.id]) || ipDefaultName();
            for (const d of p.deposits || []) if (d.thb > 0) {
                const date = bangkokDate(d.at);
                live.set(d.id, { p: p.id, t: type, n: name, legacy: IP_LEGACY(p.name), date, amt: Math.round(d.thb * 100) / 100, k: key(date, d.thb) });
            }
        }
        if (!live.size && !Object.keys(imported).length) return 0;
        const { data: rows, error: readErr } = await db.from('investments').select('id, asset_type, asset_name, amount, investment_date').eq('user_id', user.id);
        if (readErr) throw readErr;
        const used = new Set();
        const findRow = (type, names, k) => rows.find(r => !used.has(r.id) && r.asset_type === type && names.includes(r.asset_name) && key(r.investment_date, r.amount) === k && String(r.investment_date) >= IP_SINCE);
        const inserts = [], renames = [], removes = [];
        // 1) เคยบันทึกแล้ว แต่ถูกยกเลิก/ถอนคืน/เปลี่ยนจำนวนใน InvestPui → ลบรายการเดิม (ถ้ายังอยู่)
        for (const [id, rec] of Object.entries(imported)) {
            const l = live.get(id);
            if (l && l.k === rec.k) { const r = findRow(rec.t, [rec.n], rec.k); if (r) used.add(r.id); continue; }
            if (!map[rec.p]) continue; // เลิกจับคู่พอร์ตนี้แล้ว → ไม่แตะ
            const r = findRow(rec.t, [rec.n], rec.k);
            if (r) { removes.push(r.id); used.add(r.id); }
            delete imported[id];
        }
        // 2) รายการเติมใหม่ → บันทึกครั้งเดียว
        for (const [id, l] of live) {
            if (imported[id]) continue;
            const r = findRow(l.t, [l.n, l.legacy], l.k);
            if (r) { used.add(r.id); if (r.asset_name !== l.n) renames.push({ id: r.id, to: l.n }); }
            else if (!boot) inserts.push({ user_id: user.id, asset_type: l.t, asset_name: l.n, amount: l.amt, current_value: l.amt, investment_date: l.date, funded_from_cash: false });
            imported[id] = { p: l.p, t: l.t, n: l.n, k: l.k };
        }
        for (const id of removes) { const { error } = await db.from('investments').delete().eq('id', id); if (error) throw error; }
        for (const r of renames) { const { error } = await db.from('investments').update({ asset_name: r.to }).eq('id', r.id); if (error) throw error; }
        if (inserts.length) { const { error } = await db.from('investments').insert(inserts); if (error) throw error; }
        const { error: metaErr } = await db.auth.updateUser({ data: { ipImported: imported } });
        if (metaErr) throw metaErr;
        if (inserts.length + renames.length + removes.length) await fetchAllInvestments();
        return inserts.length + removes.length;
    };
    let ipBusy = null;
    const ipSync = (manual = false) => {
        // กันดึงซ้อนกัน (เปิดแอป + กดปุ่มพร้อมกัน) ซึ่งทำให้บันทึกซ้ำ
        if (ipBusy) return ipBusy;
        ipBusy = ipSyncRun(manual).finally(() => { ipBusy = null; });
        return ipBusy;
    };
    const ipSyncRun = async (manual = false) => {
        const cfg = ipLoad();
        if (!manual && cfg.disabled) return;
        if (!manual && cfg.lastSync && Date.now() - cfg.lastSync < 60000) { ipShowLast(cfg); return; }
        ipStatus('<span class="ip-line"><b>InvestPui</b> กำลังดึงมูลค่าพอร์ต…</span>');
        document.getElementById('ip-sync-btn')?.classList.add('spin');
        try {
            const summary = await ipFetchSummary(cfg.url);
            ipLastSummary = summary;
            const map = cfg.map || ipDefaultMap(summary);
            const imported = await ipImportDeposits(summary, map, cfg);
            const totals = {};
            for (const p of summary.portfolios || []) {
                const type = map[p.id];
                if (!type || p.investedThb == null) continue;
                // พอร์ตที่มีการเติมเงิน: เงินที่ยังไม่ได้ซื้อหุ้น (เงินสด) ก็เป็นส่วนของเงินลงทุนนี้ → นับมูลค่าด้วย
                const withCash = cfg.includeCash || p.hasLedger || (p.deposits || []).length > 0;
                totals[type] = (totals[type] || 0) + p.investedThb + (withCash ? (p.cashThb || 0) : 0);
            }
            const missing = (summary.portfolios || []).filter(p => map[p.id]).flatMap(p => p.missing || []);
            const changed = [], skipped = [];
            for (const [type, total] of Object.entries(totals)) {
                const current = allInvestments.filter(inv => inv.asset_type === type && remainingCost(inv) > 0.00001).reduce((s, inv) => s + remainingValue(inv), 0);
                if (Math.abs(current - total) < 0.5) continue;
                const err = await applyTypeTotal(type, total);
                if (err) skipped.push(`${type}: ${err.message}`); else changed.push(`${type} ฿${formatMoney(total)}`);
            }
            const next = { ...cfg, map, lastSync: Date.now(), lastTotals: totals, lastChanged: changed.length, lastText: [imported ? `อัปเดตเงินลงทุนจาก InvestPui ${imported} รายการ` : '', changed.length ? changed.join(' · ') : 'มูลค่าตรงกับพอร์ตแล้ว'].filter(Boolean).join(' · ') };
            ipSave(next);
            if (changed.length || imported) await fetchAllInvestments();
            ipShowLast(next, skipped.concat(missing.length ? [`ไม่พบราคา: ${missing.join(', ')}`] : []));
        } catch (e) {
            document.getElementById('ip-sync-btn')?.classList.remove('spin');
            ipStatus(`<span class="ip-line"><b>InvestPui</b></span><span class="ip-err">อัปเดตไม่สำเร็จ · ${escapeHtml(e.message)}</span>`);
        }
    };
    const ipShowLast = (cfg, warn = []) => {
        document.getElementById('ip-sync-btn')?.classList.remove('spin');
        if (!cfg.lastSync) { ipStatus('<span class="ip-line"><b>InvestPui</b> ยังไม่ได้อัปเดต</span>'); return; }
        const d = new Date(cfg.lastSync);
        const today = new Date().toDateString() === d.toDateString();
        const t = today ? d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        ipStatus(`<span class="ip-line"><b>InvestPui</b> อัปเดตล่าสุด ${t}</span>${warn.length ? `<span class="ip-err">${escapeHtml(warn.join(' · '))}</span>` : ''}`);
    };
    const ipRenderMap = (summary, cfg) => {
        const map = cfg.map || ipDefaultMap(summary);
        const opts = (sel) => ['<option value="">ไม่ใช้</option>', ...allAssetTypes.filter(t => t.name !== CASH_ASSET_TYPE).map(t => `<option value="${escapeHtml(t.name)}"${t.name === sel ? ' selected' : ''}>${escapeHtml(t.name)}</option>`)].join('');
        document.getElementById('ip-map').innerHTML = (summary.portfolios || []).map(p => `
            <div class="ip-map-row">
                <div>${escapeHtml(p.name)}<small>${p.cur === 'THB' ? 'กองทุนรวม' : 'หุ้น (USD)'} · ฿${formatMoney(p.investedThb || 0)}${p.cashThb ? ` + เงินสด ฿${formatMoney(p.cashThb)}` : ''}</small></div>
                <select data-pf="${escapeHtml(p.id)}">${opts(map[p.id] || '')}</select>
                <input type="text" data-pf-name="${escapeHtml(p.id)}" value="${escapeHtml((cfg.names || {})[p.id] || '')}" placeholder="ชื่อรายการเมื่อเติมเงิน · ${escapeHtml(map[p.id] ? ipDefaultName() : 'เช่น DIME')}" style="grid-column:1/-1">
            </div>`).join('') || '<p class="form-info">ไม่พบพอร์ต</p>';
    };
    const ipOpenSettings = async () => {
        const cfg = ipLoad();
        document.getElementById('ip-url').value = cfg.url || IP_DEFAULT_URL;
        document.getElementById('ip-include-cash').checked = !!cfg.includeCash;
        document.getElementById('ip-modal-container').classList.remove('hidden');
        try {
            const summary = ipLastSummary || await ipFetchSummary(cfg.url);
            ipLastSummary = summary;
            ipRenderMap(summary, cfg);
        } catch (e) {
            document.getElementById('ip-map').innerHTML = `<p class="ip-err">โหลดรายชื่อพอร์ตไม่ได้: ${escapeHtml(e.message)}</p>`;
        }
    };
    const ipSaveSettings = async () => {
        const map = {};
        document.querySelectorAll('#ip-map select[data-pf]').forEach(sel => { map[sel.dataset.pf] = sel.value; });
        const names = {};
        document.querySelectorAll('#ip-map input[data-pf-name]').forEach(inp => { if (inp.value.trim()) names[inp.dataset.pfName] = inp.value.trim(); });
        const url = document.getElementById('ip-url').value.trim() || IP_DEFAULT_URL;
        const prev = ipLoad();
        if (url !== (prev.url || IP_DEFAULT_URL)) ipLastSummary = null;
        ipSave({ ...prev, url, map: Object.keys(map).length ? map : prev.map, includeCash: document.getElementById('ip-include-cash').checked, names, lastSync: 0 });
        document.getElementById('ip-modal-container').classList.add('hidden');
        await ipSync(true);
    };

