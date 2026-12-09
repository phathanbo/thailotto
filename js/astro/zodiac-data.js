export const NAKSAT_LIST = [
  { name: 'ชวด (หนู)', short: 'ชวด', nums: ['1', '4', '9'] },
  { name: 'ฉลู (วัว)', short: 'ฉลู', nums: ['2', '5', '8'] },
  { name: 'ขาล (เสือ)', short: 'ขาล', nums: ['3', '7', '9'] },
  { name: 'เถาะ (กระต่าย)', short: 'เถาะ', nums: ['4', '6', '8'] },
  { name: 'มะโรง (งูใหญ่)', short: 'มะโรง', nums: ['5', '1', '9'] },
  { name: 'มะเส็ง (งูเล็ก)', short: 'มะเส็ง', nums: ['6', '2', '8'] },
  { name: 'มะเมีย (ม้า)', short: 'มะเมีย', nums: ['7', '3', '9'] },
  { name: 'มะแม (แพะ)', short: 'มะแม', nums: ['8', '4', '0'] },
  { name: 'วอก (ลิง)', short: 'วอก', nums: ['9', '5', '1'] },
  { name: 'ระกา (ไก่)', short: 'ระกา', nums: ['0', '6', '2'] },
  { name: 'จอ (หมา)', short: 'จอ', nums: ['1', '7', '3'] },
  { name: 'กุน (หมู)', short: 'กุน', nums: ['2', '8', '4'] }
];

export const ZODIAC_BY_DATE = [
  { name: 'มังกร', element: 'ดิน', nums: ['7', '8', '0'], check: (m, d) => (m === 1 && d >= 15) || (m === 2 && d <= 12) },
  { name: 'กุมภ์', element: 'ลม', nums: ['8', '4', '0'], check: (m, d) => (m === 2 && d >= 13) || (m === 3 && d <= 14) },
  { name: 'มีน', element: 'น้ำ', nums: ['5', '2', '9'], check: (m, d) => (m === 3 && d >= 15) || (m === 4 && d <= 12) },
  { name: 'เมษ', element: 'ไฟ', nums: ['3', '1', '9'], check: (m, d) => (m === 4 && d >= 13) || (m === 5 && d <= 14) },
  { name: 'พฤษภ', element: 'ดิน', nums: ['6', '2', '5'], check: (m, d) => (m === 5 && d >= 15) || (m === 6 && d <= 14) },
  { name: 'เมถุน', element: 'ลม', nums: ['4', '5', '8'], check: (m, d) => (m === 6 && d >= 15) || (m === 7 && d <= 14) },
  { name: 'กรกฎ', element: 'น้ำ', nums: ['2', '6', '7'], check: (m, d) => (m === 7 && d >= 15) || (m === 8 && d <= 15) },
  { name: 'สิงห์', element: 'ไฟ', nums: ['1', '3', '9'], check: (m, d) => (m === 8 && d >= 16) || (m === 9 && d <= 16) },
  { name: 'กันย์', element: 'ดิน', nums: ['4', '6', '5'], check: (m, d) => (m === 9 && d >= 17) || (m === 10 && d <= 16) },
  { name: 'ตุลย์', element: 'ลม', nums: ['6', '4', '8'], check: (m, d) => (m === 10 && d >= 17) || (m === 11 && d <= 15) },
  { name: 'พิจิก', element: 'น้ำ', nums: ['3', '7', '8'], check: (m, d) => (m === 11 && d >= 16) || (m === 12 && d <= 15) },
  { name: 'ธนู', element: 'ไฟ', nums: ['5', '9', '1'], check: (m, d) => (m === 12 && d >= 16) || (m === 1 && d <= 14) }
];

export const ZODIAC_SYMBOLS = {
  aries: '♈', taurus: '♉', gemini: '♊', cancer: '♋',
  leo: '♌', virgo: '♍', libra: '♎', scorpio: '♏',
  sagittarius: '♐', capricorn: '♑', aquarius: '♒', pisces: '♓'
};

export function getNaksatByYear(year) {
  const idx = ((year - 4) % 12 + 12) % 12;
  return NAKSAT_LIST[idx];
}

export function getZodiacByDate(month, day) {
  return ZODIAC_BY_DATE.find(item => item.check(month, day)) || ZODIAC_BY_DATE[0];
}
