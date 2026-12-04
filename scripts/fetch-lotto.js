const admin = require('firebase-admin');

// 1. เชื่อมต่อ Firebase ด้วย Service Account จาก Environment Variable หรือ Secret
let serviceAccount;
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT.startsWith('{')) {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  } else {
    // กรณีระบุเป็น path ไปยังไฟล์ serviceAccountKey.json
    serviceAccount = require(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
} catch (e) {
  console.error('กรุณาตั้งค่า Environment Variable: FIREBASE_SERVICE_ACCOUNT ให้ถูกต้อง');
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});
const db = admin.firestore();

// แปลงวันที่ไทยเป็นรูปแบบ YYYY-MM-DD สำหรับใช้เป็น Document ID
function parseThaiDateToISO(dateStr) {
  const months = {
    'มกราคม': '01', 'กุมภาพันธ์': '02', 'มีนาคม': '03', 'เมษายน': '04',
    'พฤษภาคม': '05', 'มิถุนายน': '06', 'กรกฎาคม': '07', 'สิงหาคม': '08',
    'กันยายน': '09', 'ตุลาคม': '10', 'พฤศจิกายน': '11', 'ธันวาคม': '12'
  };
  const parts = dateStr.trim().split(/\s+/);
  const day = parts[0].padStart(2, '0');
  const month = months[parts[1]] || '01';
  let yearCE = parseInt(parts[2], 10);
  if (yearCE > 2400) yearCE -= 543;
  return `${yearCE}-${month}-${day}`;
}

function formatISOToThaiDate(isoStr) {
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const [year, month, day] = isoStr.split('-').map(Number);
  if (!year || !month || !day) return isoStr;
  return `${day} ${thaiMonths[month - 1]} ${year + 543}`;
}

async function fetchAndSaveLottery() {
  try {
    console.log('กำลังดึงข้อมูลจาก API กองสลาก...');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const response = await fetch('https://www.glo.or.th/api/lottery/getLatestLottery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeout);

    const json = await response.json();
    if (!json || !json.response || !json.response.data) {
      throw new Error('โครงสร้างข้อมูลจาก API ไม่ถูกต้อง');
    }

    const resData = json.response;
    const docId = resData.date || (typeof resData.displayDate === 'string' ? parseThaiDateToISO(resData.displayDate) : new Date().toISOString().slice(0, 10));
    const displayDate = typeof resData.displayDate === 'string'
      ? resData.displayDate
      : (resData.displayDate?.th || formatISOToThaiDate(docId));
    const prizes = resData.data;

    // ตรวจสอบว่ามีงวดนี้ใน Firestore หรือยัง
    const docRef = db.collection('lottery_results').doc(docId);
    const docSnap = await docRef.get();

    if (docSnap.exists) {
      console.log(`งวดวันที่ ${displayDate} (${docId}) มีอยู่ในระบบแล้ว ข้ามการบันทึก`);
      return;
    }

    // จัดเตรียมข้อมูลสำหรับบันทึกลง Firestore
    const lotteryRecord = {
      drawDateISO: docId,
      displayDate: displayDate,
      firstPrize: prizes.first?.number?.map(n => n.value) || [],
      nearFirst: prizes.near1?.number?.map(n => n.value) || [],
      frontThree: prizes.last3f?.number?.map(n => n.value) || [],
      backThree: prizes.last3b?.number?.map(n => n.value) || [],
      backTwo: prizes.last2?.number?.map(n => n.value) || [],
      secondPrize: prizes.second?.number?.map(n => n.value) || [],
      thirdPrize: prizes.third?.number?.map(n => n.value) || [],
      fourthPrize: prizes.fourth?.number?.map(n => n.value) || [],
      fifthPrize: prizes.fifth?.number?.map(n => n.value) || [],
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };

    // ตรวจสอบว่ารางวัลที่ 1 ออกครบ 6 หลักหรือยัง (ป้องกันการบันทึกตอนกำลังหมุนวงล้อ)
    if (!lotteryRecord.firstPrize[0] || lotteryRecord.firstPrize[0].includes('x') || lotteryRecord.firstPrize[0].length !== 6) {
      console.log('ผลรางวัลยังออกไม่ครบหรืออยู่ระหว่างการออกรางวัล รอรอบถัดไป...');
      return;
    }

    await docRef.set(lotteryRecord);
    console.log(`บันทึกผลสลากงวดวันที่ ${displayDate} (${docId}) สำเร็จ!`);

  } catch (error) {
    console.error('เกิดข้อผิดพลาด:', error.message || error);
    process.exit(1);
  }
}

fetchAndSaveLottery();
