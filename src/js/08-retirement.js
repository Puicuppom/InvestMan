    // ลงทุนแมน · คำนวณเกษียณ · จำค่าในเครื่อง
    function calculateRetirement(event) {
        event.preventDefault(); retirementErrorMessage.textContent = '';
        retirementResultsDiv.classList.add('hidden');
        const initial = parseFloat(unformatNumberInput(retirementInitialInvestmentEl.value)) || 0;
        const monthly = parseFloat(unformatNumberInput(retirementMonthlyInvestmentEl.value)) || 0;
        const annualReturn = parseFloat(retirementAnnualReturnEl.value) || 0;
        const birthDate = new Date(retirementBirthDateEl.value);
        const retirementAge = parseInt(retirementAgeEl.value);
        const lifeExpectancy = parseInt(retirementLifeExpectancyEl.value);
        if (!retirementBirthDateEl.value || !retirementAge || !lifeExpectancy || retirementAge <= 0 || lifeExpectancy <= retirementAge) { retirementErrorMessage.textContent = 'กรุณากรอกข้อมูลให้ถูกต้อง'; retirementResultsDiv.classList.add('hidden'); return; }
        const today = new Date();
        let currentAge = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) currentAge--;
        if (!Number.isFinite(birthDate.getTime()) || birthDate > today ||
            ![initial, monthly, annualReturn, retirementAge, lifeExpectancy].every(Number.isFinite) ||
            initial < 0 || monthly < 0 || annualReturn <= -100 || lifeExpectancy > 150) {
            retirementErrorMessage.textContent = 'กรุณาตรวจสอบข้อมูล: เงินลงทุนต้องไม่ติดลบ ผลตอบแทนต้องมากกว่า -100% และอายุสิ้นสุดไม่เกิน 150 ปี'; return;
        }
        if (retirementAge <= currentAge) { retirementErrorMessage.textContent = 'อายุที่ต้องการเกษียณต้องมากกว่าอายุปัจจุบัน'; return; }
        const retirementYear = birthDate.getFullYear() + retirementAge;
        const yearsInRetirement = lifeExpectancy - retirementAge;
        const monthlyReturn = annualReturn / 100 / 12;
        const projectionStart = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        const totalMonthsToInvest = (retirementYear - projectionStart.getFullYear()) * 12 + birthDate.getMonth() - projectionStart.getMonth();
        const totalMonthsInRetirement = yearsInRetirement * 12;
        const fvInitial = initial * Math.pow(1 + monthlyReturn, totalMonthsToInvest);
        const fvMonthly = monthlyReturn === 0 ? monthly * totalMonthsToInvest : monthly * (Math.expm1(totalMonthsToInvest * Math.log1p(monthlyReturn)) / monthlyReturn);
        const totalNestEgg = fvInitial + fvMonthly;
        let monthlyWithdrawal = 0;
        if (monthlyReturn !== 0 && isFinite(totalNestEgg)) { monthlyWithdrawal = totalNestEgg * monthlyReturn / -Math.expm1(-totalMonthsInRetirement * Math.log1p(monthlyReturn)); }
        else if (isFinite(totalNestEgg) && totalMonthsInRetirement > 0) monthlyWithdrawal = totalNestEgg / totalMonthsInRetirement;
        if (![totalNestEgg, monthlyWithdrawal].every(Number.isFinite)) {
            retirementErrorMessage.textContent = 'ค่าที่กรอกทำให้ยอดเงินสูงเกินขอบเขตที่คำนวณได้ กรุณาลดค่าลง'; return;
        }
        const yearlyBalances = [];
        let balance = initial;
        const totalMonths = totalMonthsToInvest + totalMonthsInRetirement;
        for (let month = 0; month < totalMonths; month++) {
            const date = new Date(projectionStart.getFullYear(), projectionStart.getMonth() + month + 1, 0);
            const year = date.getFullYear();
            const investing = month < totalMonthsToInvest;
            let row = yearlyBalances[yearlyBalances.length - 1];
            if (!row || row.year !== year + 543) {
                row = { year: year + 543, age: 0, stage: year === retirementYear ? 'ปีเกษียณ' : investing ? 'สะสมเงิน' : 'หลังเกษียณ',
                    opening: balance, contribution: 0, returns: 0, withdrawal: 0, balance, months: 0, investmentMonths: 0, withdrawalMonths: 0 };
                yearlyBalances.push(row);
            }
            row.returns += balance * monthlyReturn;
            row.contribution += investing ? monthly : 0;
            row.withdrawal += investing ? 0 : monthlyWithdrawal;
            balance = balance * (1 + monthlyReturn) + (investing ? monthly : -monthlyWithdrawal);
            row.balance = Math.abs(balance) < 0.000001 ? 0 : balance;
            row.months++;
            row.investmentMonths += investing ? 1 : 0;
            row.withdrawalMonths += investing ? 0 : 1;
            row.age = year - birthDate.getFullYear() - (date.getMonth() < birthDate.getMonth() ? 1 : 0);
        }
        displayRetirementResults({ totalMonthsToInvest, retirementAge, totalNestEgg, yearsInRetirement, lifeExpectancy, monthlyWithdrawal, yearlyBalances, initial, startMonth: projectionStart.getMonth() });
        saveRetirementDataToLocalStorage();
    }
    function displayRetirementResults(data) {
        const formatter = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' });
        retirementYearsToInvestSpan.textContent = `${Math.floor(data.totalMonthsToInvest / 12)} ปี ${data.totalMonthsToInvest % 12} เดือน`;
        retirementAgeAtRetirementSpan.textContent = data.retirementAge;
        retirementTotalSpan.textContent = formatter.format(data.totalNestEgg);
        retirementYearsInRetirementSpan.textContent = data.yearsInRetirement.toFixed(0);
        retirementAgeAtEndSpan.textContent = data.lifeExpectancy;
        retirementMonthlyWithdrawalSpan.textContent = formatter.format(data.monthlyWithdrawal);
        const startMonthName = new Date(2000, data.startMonth, 1).toLocaleDateString('th-TH', { month: 'long' });
        document.getElementById('retirement-yearly-note').textContent = `ตั้งต้น ${formatter.format(data.initial)} เริ่มคำนวณเดือนหน้า ปี ${data.yearlyBalances[0].year}: ${startMonthName}–ธันวาคม (${data.yearlyBalances[0].months} เดือน) ไม่นับเงินลงทุนและผลตอบแทนเดือนปัจจุบัน`;
        const retirementRow = data.yearlyBalances.find(row => row.stage === 'ปีเกษียณ');
        document.getElementById('retirement-transition-note').textContent = retirementRow
            ? `ปี ${retirementRow.year}: ลงทุน ${retirementRow.investmentMonths} เดือน / ถอน ${retirementRow.withdrawalMonths} เดือน (เริ่มถอนเดือนเกิด)` : '';
        const wholeBaht = value => value.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
        const moneyCell = (label, value, cls = '') => `<td data-label="${label}" class="${cls}${Math.round(value) === 0 ? ' zero' : ''}" title="${formatter.format(value)}" aria-label="${label} ${formatter.format(value)}">${wholeBaht(value)}</td>`;
        document.getElementById('retirement-yearly-table').innerHTML = `
            <thead><tr><th scope="col">ปี พ.ศ.</th><th scope="col">ต้นงวด</th><th scope="col">ลงทุน</th><th scope="col">ผลตอบแทน</th><th scope="col">ถอน</th><th scope="col">คงเหลือ</th></tr><tr class="ry-mhead" aria-hidden="true"><th>ปี</th><th>ระหว่างปี</th><th>เงินสะสม</th></tr></thead>
            <tbody>${data.yearlyBalances.map(row => `<tr class="${row.stage === 'ปีเกษียณ' ? 'retirement-milestone' : ''}">
                <td data-label="ปี พ.ศ." class="ry-year" aria-label="ปี ${row.year}${row.stage === 'ปีเกษียณ' ? ' เกษียณ' : ''}">${row.year}<small class="ry-age">${row.stage === 'ปีเกษียณ' ? 'เกษียณ ' : 'อายุ '}${row.age}</small></td>
                ${moneyCell('ต้นงวด', row.opening, 'ry-open')}${moneyCell('ลงทุน', row.contribution, 'ry-in')}
                ${moneyCell('ผลตอบแทน', row.returns, 'ry-ret')}${moneyCell('ถอน', row.withdrawal, 'ry-out')}${moneyCell('คงเหลือ', row.balance, 'ry-bal')}
            </tr>`).join('')}</tbody>`;
        retirementResultsDiv.classList.remove('hidden');
    }
    function saveRetirementDataToLocalStorage() {
        const data = { initialInvestment: unformatNumberInput(retirementInitialInvestmentEl.value), monthlyInvestment: unformatNumberInput(retirementMonthlyInvestmentEl.value), annualReturn: retirementAnnualReturnEl.value, birthDate: retirementBirthDateEl.value, retirementAge: retirementAgeEl.value, lifeExpectancy: retirementLifeExpectancyEl.value };
        localStorage.setItem(RETIREMENT_STORAGE_KEY, JSON.stringify(data));
    }
    function loadRetirementDataFromLocalStorage() {
        const savedData = localStorage.getItem(RETIREMENT_STORAGE_KEY);
        if (savedData) {
            const data = JSON.parse(savedData);
            retirementInitialInvestmentEl.value = formatNumberInput(data.initialInvestment);
            retirementMonthlyInvestmentEl.value = formatNumberInput(data.monthlyInvestment);
            retirementAnnualReturnEl.value = data.annualReturn;
            retirementBirthDateEl.value = data.birthDate;
            retirementAgeEl.value = data.retirementAge;
            retirementLifeExpectancyEl.value = data.lifeExpectancy;
        }
    }
    function resetAllData() { retirementForm.reset(); localStorage.removeItem(RETIREMENT_STORAGE_KEY); retirementResultsDiv.classList.add('hidden'); retirementErrorMessage.textContent = ''; }

