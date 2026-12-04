const admin = require('firebase-admin');

// เชื่อมต่อ Firebase
let serviceAccount;
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT.startsWith('{')) {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  } else {
    serviceAccount = require(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
} catch (e) {
  console.error('กรุณาตั้งค่า Environment Variable: FIREBASE_SERVICE_ACCOUNT (JSON string หรือ Path ของไฟล์)');
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});
const db = admin.firestore();

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function parseSanookCodeToDates(code) {
  // code เช่น "16112569" -> DDMMYYYY (พ.ศ.)
  const day = parseInt(code.slice(0, 2), 10);
  const month = parseInt(code.slice(2, 4), 10);
  const yearBE = parseInt(code.slice(4, 8), 10);
  const yearCE = yearBE - 543;
  const drawDateISO = `${yearCE}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const displayDate = `${day} ${THAI_MONTHS[month - 1]} ${yearBE}`;
  return { drawDateISO, displayDate };
}

async function fetchArchiveUrls(maxDraws = 240) {
  const urls = [];
  const seen = new Set();
  let page = 1;

  while (urls.length < maxDraws && page <= 20) {
    const archiveUrl = page === 1
      ? 'https://news.sanook.com/lotto/archive/'
      : `https://news.sanook.com/lotto/archive/page/${page}/`;

    const res = await fetch(archiveUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) break;
    const html = await res.text();
    const matches = html.match(/https:\/\/news\.sanook\.com\/lotto\/check\/(\d{8})\//g) || [];
    if (matches.length === 0) break;

    let addedInPage = 0;
    for (const url of matches) {
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
        addedInPage++;
        if (urls.length >= maxDraws) break;
      }
    }
    if (addedInPage === 0) break;
    page++;
    await sleep(300);
  }
  return urls;
}

async function fetchDrawFromSanook(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const nums = [...html.matchAll(/class="lotto__number[^"]*"[^>]*>([^<]+)</g)].map(m => m[1].trim());
  if (nums.length < 173 || !/^\d{6}$/.test(nums[0])) {
    throw new Error(`โครงสร้างเลขรางวัลไม่ครบ (${nums.length} ตัว)`);
  }

  return {
    firstPrize: [nums[0]],
    frontThree: nums.slice(1, 3),
    backThree: nums.slice(3, 5),
    backTwo: [nums[5]],
    nearFirst: nums.slice(6, 8),
    secondPrize: nums.slice(8, 13),
    thirdPrize: nums.slice(13, 23),
    fourthPrize: nums.slice(23, 73),
    fifthPrize: nums.slice(73, 173)
  };
}

async function runBackfill() {
  const maxDraws = parseInt(process.env.MAX_DRAWS || '240', 10);
  console.log('====================================================');
  console.log(`  เริ่มต้นระบบ Backfill จาก Sanook (สูงสุด ${maxDraws} งวด / ~10 ปี)`);
  console.log('====================================================');

  const urls = await fetchArchiveUrls(maxDraws);
  console.log(`พบหน้างวดย้อนหลังทั้งหมด ${urls.length} งวด\n`);

  let addedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;

  for (const url of urls) {
    const codeMatch = url.match(/\/check\/(\d{8})\//);
    if (!codeMatch) continue;
    const { drawDateISO, displayDate } = parseSanookCodeToDates(codeMatch[1]);

    const docRef = db.collection('lottery_results').doc(drawDateISO);
    const docSnap = await docRef.get();
    if (docSnap.exists) {
      skippedCount++;
      continue;
    }

    try {
      const prizes = await fetchDrawFromSanook(url);
      await docRef.set({
        drawDateISO,
        displayDate,
        ...prizes,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log(`[บันทึกสำเร็จ] ${displayDate} (${drawDateISO}) - รางวัลที่ 1: ${prizes.firstPrize[0]}`);
      addedCount++;
    } catch (err) {
      console.log(`[ข้าม] ${displayDate} (${drawDateISO}): ${err.message}`);
      errorCount++;
    }

    await sleep(350);
  }

  console.log('\n============== สรุปผลการ Backfill ==============');
  console.log(`เพิ่มข้อมูลใหม่: ${addedCount} งวด`);
  console.log(`มีอยู่แล้ว (ข้าม): ${skippedCount} งวด`);
  console.log(`ไม่พบ/ผิดพลาด: ${errorCount} งวด`);
  console.log('================================================');
}

runBackfill();
