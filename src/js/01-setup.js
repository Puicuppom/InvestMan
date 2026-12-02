    // ลงทุนแมน · เชื่อม Supabase · ตัวแปรหลัก · Service Worker · บันทึกยอดสิ้นปี · อิลิเมนต์ในหน้า
    const SUPABASE_URL = "https://fmbympgecspgqtnazrbm.supabase.co";
    const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZtYnltcGdlY3NwZ3F0bmF6cmJtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA3NDkwOTksImV4cCI6MjA2NjMyNTA5OX0.rqOrNDNRTF7WnDS6utTTKfFoNZKPiMZV_ttqYzYCaJs";
    const { createClient } = supabase;
    const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    // --- GLOBAL VARIABLES ---
    let allInvestments = [];
    let allSales = [];
    let yearlySnapshots = [];
    let allAssetTypes = [];
    let currentView = 'summary';
    const DEFAULT_ASSET_TYPES = ['หุ้นต่างประเทศ', 'กองทุนรวม'];
    const CASH_ASSET_TYPE = 'เงินสด';
    const CASH_ASSET_NAME = 'เงินสด';

    // === ส่วนที่เพิ่มสำหรับปักหมุด (Service Worker) ===
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js')
                .then(reg => console.log('SW Registered'))
                .catch(err => console.log('SW Registration Failed', err));
        });
    }
    // ==========================================

    window.saveSnapshot = async (year, totalInvest) => {
    const value = prompt(`ระบุมูลค่าพอร์ตสุทธิ ณ สิ้นปี พ.ศ. ${year + 543}:`);
    if (value === null || isNaN(parseFloat(value))) return;

    try {
        const { data: { user } } = await db.auth.getUser();
        
        // แก้ไขบรรทัดนี้ เพิ่ม { onConflict: 'user_id,year' }
        const { error } = await db.from('yearly_snapshots').upsert({
            user_id: user.id,
            year: year,
            portfolio_value: parseFloat(value),
            total_investment: totalInvest
        }, { onConflict: 'user_id,year' }); // <--- เพิ่มส่วนนี้เข้าไป

        if (error) throw error;
        alert('บันทึกข้อมูลเรียบร้อยแล้ว');
        await fetchAllInvestments(); 
    } catch (error) {
        alert('เกิดข้อผิดพลาด: ' + error.message);
    }
};

    const authContainer = document.getElementById('auth-container');
    const appContainer = document.getElementById('app-container');
    const userEmailDisplay = document.getElementById('user-email-display');
    const summaryView = document.getElementById('summary-view');
    const analysisView = document.getElementById('analysis-view');
    const retirementView = document.getElementById('retirement-view');
    const addInvestmentSection = document.getElementById('add-investment-section');
    const investmentDateEl = document.getElementById('investment_date');
    const updateValueModalContainer = document.getElementById('update-value-modal-container');
    const editInvestmentModalContainer = document.getElementById('edit-investment-modal-container');
    const retirementForm = document.getElementById('retirement-form');
    const retirementInitialInvestmentEl = document.getElementById('initialInvestment');
    const retirementMonthlyInvestmentEl = document.getElementById('monthlyInvestment');
    const retirementAnnualReturnEl = document.getElementById('annualReturn');
    const retirementBirthDateEl = document.getElementById('birthDate');
    const retirementAgeEl = document.getElementById('retirementAge');
    const retirementLifeExpectancyEl = document.getElementById('lifeExpectancy');
    const retirementResetButton = document.getElementById('resetButton');
    const retirementResultsDiv = document.getElementById('results');
    const retirementYearsToInvestSpan = document.getElementById('yearsToInvest');
    const retirementAgeAtRetirementSpan = document.getElementById('ageAtRetirement');
    const retirementTotalSpan = document.getElementById('retirementTotal');
    const retirementYearsInRetirementSpan = document.getElementById('yearsInRetirement');
    const retirementAgeAtEndSpan = document.getElementById('ageAtEnd');
    const retirementMonthlyWithdrawalSpan = document.getElementById('monthlyWithdrawal');
    const retirementErrorMessage = document.getElementById('error-message');
    const RETIREMENT_STORAGE_KEY = 'retirementCalculatorData';
    const filterMonthEl = document.getElementById('filter-month');
    const filterYearEl = document.getElementById('filter-year');
    const manageAssetTypesModal = document.getElementById('manage-asset-types-modal-container');
    const assetTypesListEl = document.getElementById('asset-types-list');
    const newAssetTypeNameEl = document.getElementById('new-asset-type-name');
    const sellModalContainer = document.getElementById('sell-modal-container');
    const sellHoldingEl = document.getElementById('sell-holding');
    const sellHoldingInfoEl = document.getElementById('sell-holding-info');
    const sellCostEl = document.getElementById('sell-cost');
    const sellProceedsEl = document.getElementById('sell-proceeds');
    const sellDateEl = document.getElementById('sell-date');
    const sellKeepCashEl = document.getElementById('sell-keep-cash');
    const spendCashModal = document.getElementById('spend-cash-modal-container');
    const useCashCheckbox = document.getElementById('use-cash-checkbox');
    const cashBalanceHintEl = document.getElementById('cash-balance-hint');


