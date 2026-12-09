export function getThaksaInfo(dayOfWeek) {
  const thaksaRing = [
    { num: 1, name: 'อาทิตย์ (๑)' },
    { num: 2, name: 'จันทร์ (๒)' },
    { num: 3, name: 'อังคาร (๓)' },
    { num: 4, name: 'พุธ (๔)' },
    { num: 7, name: 'เสาร์ (๗)' },
    { num: 5, name: 'พฤหัสบดี (๕)' },
    { num: 8, name: 'ราหู (๘)' },
    { num: 6, name: 'ศุกร์ (๖)' }
  ];

  const startMap = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 5, 5: 7, 6: 4 };
  const roles = ['บริวาร', 'อายุ', 'เดช', 'ศรี', 'มูละ', 'อุตสาหะ', 'มนตรี', 'กาลกิณี'];
  const startIndex = startMap[dayOfWeek];
  const result = {};
  const list = [];

  roles.forEach((role, idx) => {
    const planet = thaksaRing[(startIndex + idx) % 8];
    result[role] = planet;
    list.push({ role, ...planet });
  });

  return { map: result, list };
}

export function getThaiLunarInfo(dateObj) {
  const baseDate = new Date(2024, 3, 14);
  const diffDays = Math.floor((dateObj - baseDate) / (1000 * 60 * 60 * 24));
  const synodicMonth = 29.53058867;

  let lunarAge = ((diffDays + 5.2) % synodicMonth + synodicMonth) % synodicMonth;
  let phaseName = '';
  let lunarDay = 1;
  let phaseDigit = 1;

  if (lunarAge < 14.765) {
    lunarDay = Math.floor(lunarAge) + 1;
    if (lunarDay > 15) lunarDay = 15;
    phaseName = `ขึ้น ${lunarDay} ค่ำ`;
    phaseDigit = lunarDay % 10;
  } else {
    lunarDay = Math.floor(lunarAge - 14.765) + 1;
    if (lunarDay > 15) lunarDay = 15;
    phaseName = `แรม ${lunarDay} ค่ำ`;
    phaseDigit = (lunarDay + 5) % 10;
  }

  const m = dateObj.getMonth() + 1;
  const thaiMonthMap = {
    12: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6,
    6: 7, 7: 8, 8: 9, 9: 10, 10: 11, 11: 12
  };
  const thaiMonth = thaiMonthMap[m];
  const thaiMonthNames = [
    '', 'เดือนอ้าย (๑)', 'เดือนยี่ (๒)', 'เดือน ๓', 'เดือน ๔', 'เดือน ๕', 'เดือน ๖',
    'เดือน ๗', 'เดือน ๘', 'เดือน ๙', 'เดือน ๑๐', 'เดือน ๑๑', 'เดือน ๑๒'
  ];

  return {
    phaseName,
    lunarDay,
    isWaxing: lunarAge < 14.765,
    phaseDigit,
    thaiMonth,
    thaiMonthLabel: thaiMonthNames[thaiMonth]
  };
}

export function getKalayokStatus(dateObj) {
  const year = dateObj.getFullYear();
  const month = dateObj.getMonth() + 1;
  const day = dateObj.getDate();

  const astroYear = (month > 4 || (month === 4 && day >= 16)) ? year : year - 1;
  const culaSakarat = astroYear - 638;

  const tongchai = (culaSakarat * 5 + 3) % 7;
  const athibodi = (culaSakarat * 5 + 4) % 7;
  const ubat     = (culaSakarat * 5 + 2) % 7;
  const lokawinart = (culaSakarat * 5 + 6) % 7;

  const dow = dateObj.getDay();
  const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

  let status = 'วันปกติ (ปานกลาง)';
  let badgeColor = '#e2e8f0';
  let textColor = '#334155';
  let bonusDigit = null;

  if (dow === tongchai) {
    status = 'วันธงชัย (มงคลสูงสุด)';
    badgeColor = '#dcfce7';
    textColor = '#166534';
    bonusDigit = (tongchai === 0 ? 1 : tongchai + 1) % 10;
  } else if (dow === athibodi) {
    status = 'วันอธิบดี (มีอำนาจหนุน)';
    badgeColor = '#dbeafe';
    textColor = '#1e40af';
    bonusDigit = (athibodi === 0 ? 1 : athibodi + 1) % 10;
  } else if (dow === ubat) {
    status = 'วันอุบาทว์ (ระวังเลขกลับ)';
    badgeColor = '#fee2e2';
    textColor = '#991b1b';
  } else if (dow === lokawinart) {
    status = 'วันโลกาวินาศ (เน้นเลขกัน/เลขเบิ้ล)';
    badgeColor = '#fef3c7';
    textColor = '#92400e';
  }

  return {
    culaSakarat,
    status,
    badgeColor,
    textColor,
    bonusDigit,
    tongchaiName: dayNames[tongchai],
    athibodiName: dayNames[athibodi]
  };
}
