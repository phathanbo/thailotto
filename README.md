# Thai Lottery Auto Fetcher & Analytics System

ระบบดึงข้อมูลผลสลากกินแบ่งรัฐบาลอัตโนมัติ (Serverless), ตรวจผลสลาก, สถิติวิเคราะห์เลขออกบ่อย และส่งออกข้อมูล CSV ด้วย GitHub Actions + Firebase Firestore + Single-file HTML

---

## 📁 โครงสร้างโปรเจกต์

```text
thai-lotto-auto-fetcher/
├── .github/
│   └── workflows/
│       └── auto-update-lotto.yml   <-- Workflow รันทุกวันเวลา 16:30 น. และ 17:30 น. (เวลาไทย)
├── scripts/
│   ├── fetch-lotto.js              <-- สคริปต์ดึงผลงวดล่าสุดจากกองสลาก (GLO API)
│   └── backfill-lotto.js           <-- สคริปต์ดึงข้อมูลย้อนหลัง N ปีเข้า Firestore
├── package.json                    <-- กำหนด Library (firebase-admin)
├── index.html                      <-- หน้าเว็บแสดงผลแบบ Single-file พร้อมระบบตรวจและสถิติ
└── README.md                       <-- คู่มือการติดตั้งและการใช้งาน
```

---

## 🚀 ฟังก์ชันหลักที่เพิ่มเข้ามา

1. **ระบบตรวจผลรางวัลในตัว (Lottery Checker UI)**
   - ตรวจสอบสลากเลข 6 หลักแบบอัตโนมัติ รองรับทั้ง รางวัลที่ 1, ข้างเคียง, รางวัลที่ 2–5, เลขหน้า 3 ตัว, เลขท้าย 3 ตัว และเลขท้าย 2 ตัว
   - สามารถเลือกตรวจเทียบกับงวดล่าสุด หรืองวดย้อนหลังใดๆ ก็ได้

2. **แดชบอร์ดวิเคราะห์สถิติ (Statistics Dashboard)**
   - คำนวณความถี่แบบ Real-time จากข้อมูลทั้งหมดใน Firestore
   - กราฟ Bar Chart สรุป **10 อันดับเลขท้าย 2 ตัว** และ **10 อันดับเลขท้าย 3 ตัว** ที่ออกบ่อยที่สุด (Top Hot Numbers) ผ่าน Chart.js

3. **สคริปต์ Backfill สถิติย้อนหลัง (`scripts/backfill-lotto.js`)**
   - คำนวณรอบงวดปกติ (วันที่ 1 และ 16 ของทุกเดือน) รวมถึงรอบพิเศษ (17 ม.ค., 2 พ.ค., 30 ธ.ค.)
   - มีระบบตรวจเช็ค Document ซ้ำ ป้องกันการเขียนทับโดยไม่จำเป็น และเว้นระยะ Rate-limit

---

## 🛠️ วิธีการรัน Backfill สถิติย้อนหลัง (รันบนเครื่อง Local)

1. เปิด Terminal ในโฟลเดอร์โปรเจกต์นี้
2. ติดตั้ง Dependencies:
   ```bash
   npm install
   ```
3. รันสคริปต์ Backfill (ระบุจำนวนปีย้อนหลัง เช่น 5 ปี หรือ 10 ปี):
   - **บน Windows PowerShell**:
     ```powershell
     $env:FIREBASE_SERVICE_ACCOUNT = "C:\path\to\serviceAccountKey.json"
     node scripts/backfill-lotto.js 5
     ```
   - **บน macOS / Linux**:
     ```bash
     FIREBASE_SERVICE_ACCOUNT="/path/to/serviceAccountKey.json" node scripts/backfill-lotto.js 5
     ```
