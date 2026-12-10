import bcrypt from 'bcryptjs';
import { repo } from './repository.ts';

export const DEFAULT_DEPARTMENTS = [
  { departmentName: 'Cardiology', departmentCode: 'CARD', description: 'Heart and cardiovascular diagnostics, interventional cardiology, and telemetry.' },
  { departmentName: 'Neurology', departmentCode: 'NEUR', description: 'Brain, spine, stroke care, and neuromuscular disorders.' },
  { departmentName: 'Orthopedics', departmentCode: 'ORTH', description: 'Musculoskeletal trauma, joint replacement, and sports medicine.' },
  { departmentName: 'Pediatrics', departmentCode: 'PEDS', description: 'Infant, child, and adolescent preventive and acute medical care.' },
  { departmentName: 'Dermatology', departmentCode: 'DERM', description: 'Clinical dermatology, allergy diagnostics, and skin procedures.' },
  { departmentName: 'General Medicine', departmentCode: 'GMED', description: 'Internal medicine, chronic disease management, and primary inpatient care.' },
  { departmentName: 'General Surgery', departmentCode: 'GSUR', description: 'Minimally invasive and general surgical procedures.' },
  { departmentName: 'Gynecology', departmentCode: 'GYNE', description: 'Obstetrics, maternal health, and gynecological care.' },
  { departmentName: 'ENT', departmentCode: 'ENT', description: 'Ear, nose, throat, and head-and-neck specialty services.' },
  { departmentName: 'Ophthalmology', departmentCode: 'OPHT', description: 'Comprehensive eye care, cataract, and retinal diagnostics.' },
  { departmentName: 'Emergency Medicine', departmentCode: 'EMER', description: '24/7 acute trauma resuscitation and emergency triage.' },
  { departmentName: 'Radiology', departmentCode: 'RADI', description: 'Digital X-Ray, CT, MRI, and interventional ultrasound imaging.' },
  { departmentName: 'Oncology', departmentCode: 'ONCO', description: 'Medical oncology, chemotherapy protocols, and supportive care.' },
  { departmentName: 'Urology', departmentCode: 'UROL', description: 'Renal, urinary tract, and urological surgical services.' },
];

export async function ensureHospitalSettings(): Promise<any> {
  const existing = await repo.findOne('hospital_settings', { hospitalId: 'HOSP-001' });
  if (existing) return existing;
  return repo.create('hospital_settings', {
    hospitalId: 'HOSP-001',
    hospitalName: 'MediCare Multi-Specialty Hospital',
    tagline: 'Centralized Clinical & Administrative Operations',
    address: '42 Healthcare Avenue, Bengaluru, Karnataka 560001',
    phone: '+91 80 4120 8800',
    email: 'admin@medicare-hms.org',
    logoUrl: '',
    taxRate: Number(process.env.DEFAULT_TAX_RATE || 5),
    taxLabel: 'GST',
    currencySymbol: '₹',
    registrationPrefix: 'PAT',
    setupCompleted: false,
    paymentGatewayConfigured: false,
  });
}

export async function seedSyntheticHospitalData(sharedPasswordHash: string): Promise<void> {
  const existingDepts = await repo.count('departments');
  if (existingDepts > 0) return;

  // 1. Create all 14 default departments
  const deptMap: Record<string, any> = {};
  for (const d of DEFAULT_DEPARTMENTS) {
    const created = await repo.create('departments', {
      ...d,
      assignedDoctors: [],
      status: 'Active',
    });
    deptMap[d.departmentName] = created;
  }

  // 2. Create clearly labeled synthetic role accounts for testing all 9 RBAC roles
  // All use the bcrypt hash of the password chosen by the user during first-run setup (zero hardcoded passwords).
  const roleUsersData = [
    { name: 'Priya Menon (Demo Admin)', email: 'admin.demo@medicare.local', role: 'Hospital Admin', phone: '+91 98450 10002' },
    { name: 'Dr. Arjun Nair', email: 'doctor.demo@medicare.local', role: 'Doctor', phone: '+91 98450 10003', profileImage: '/src/assets/images/doctor_avatar_cardiology_1796895987860.jpg' },
    { name: 'Dr. Priya Sharma', email: 'neuro.demo@medicare.local', role: 'Doctor', phone: '+91 98450 10004', profileImage: '/src/assets/images/doctor_avatar_neurology_1796895983696.jpg' },
    { name: 'Dr. David Chen', email: 'peds.demo@medicare.local', role: 'Doctor', phone: '+91 98450 10005', profileImage: '/src/assets/images/doctor_avatar_pediatrics_1796895985009.jpg' },
    { name: 'Kavya Reddy (Demo Reception)', email: 'reception.demo@medicare.local', role: 'Receptionist', phone: '+91 98450 10006' },
    { name: 'Meera Joseph (Demo Nurse)', email: 'nurse.demo@medicare.local', role: 'Nurse', phone: '+91 98450 10007' },
    { name: 'Rohan Kulkarni (Demo Pharmacist)', email: 'pharmacy.demo@medicare.local', role: 'Pharmacist', phone: '+91 98450 10008' },
    { name: 'Sneha Iyer (Demo Lab Tech)', email: 'lab.demo@medicare.local', role: 'Laboratory Technician', phone: '+91 98450 10009' },
    { name: 'Vikram Deshmukh (Demo Accountant)', email: 'accounts.demo@medicare.local', role: 'Accountant', phone: '+91 98450 10010' },
    { name: 'Aarav Patel (Demo Patient)', email: 'patient.demo@medicare.local', role: 'Patient', phone: '+91 98450 20001' },
  ];

  const userMap: Record<string, any> = {};
  for (const u of roleUsersData) {
    const existing = await repo.findOne('users', { email: u.email });
    if (existing) {
      userMap[u.email] = existing;
    } else {
      userMap[u.email] = await repo.create('users', {
        ...u,
        passwordHash: sharedPasswordHash,
        isActive: true,
      });
    }
  }

  // 3. Create Doctors
  const doctorsSeed = [
    {
      doctorId: 'DOC-2026-0001',
      userId: userMap['doctor.demo@medicare.local']._id,
      fullName: 'Dr. Arjun Nair',
      gender: 'Male',
      profileImage: '/src/assets/images/doctor_avatar_cardiology_1796895987860.jpg',
      specialization: 'Interventional Cardiology',
      qualification: 'MBBS, MD, DM (Cardiology)',
      experience: 14,
      phone: '+91 98450 10003',
      email: 'doctor.demo@medicare.local',
      departmentId: deptMap['Cardiology']._id,
      consultationFee: 1200,
      availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startTime: '09:00', endTime: '17:00', slotDurationMinutes: 30 },
      status: 'Active',
    },
    {
      doctorId: 'DOC-2026-0002',
      userId: userMap['neuro.demo@medicare.local']._id,
      fullName: 'Dr. Priya Sharma',
      gender: 'Female',
      profileImage: '/src/assets/images/doctor_avatar_neurology_1796895983696.jpg',
      specialization: 'Clinical Neurology & Stroke',
      qualification: 'MBBS, MD, DM (Neurology)',
      experience: 11,
      phone: '+91 98450 10004',
      email: 'neuro.demo@medicare.local',
      departmentId: deptMap['Neurology']._id,
      consultationFee: 1100,
      availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startTime: '09:30', endTime: '16:30', slotDurationMinutes: 30 },
      status: 'Active',
    },
    {
      doctorId: 'DOC-2026-0003',
      userId: userMap['peds.demo@medicare.local']._id,
      fullName: 'Dr. David Chen',
      gender: 'Male',
      profileImage: '/src/assets/images/doctor_avatar_pediatrics_1796895985009.jpg',
      specialization: 'Pediatric Care & Neonatology',
      qualification: 'MBBS, MD (Pediatrics)',
      experience: 9,
      phone: '+91 98450 10005',
      email: 'peds.demo@medicare.local',
      departmentId: deptMap['Pediatrics']._id,
      consultationFee: 800,
      availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startTime: '09:00', endTime: '18:00', slotDurationMinutes: 30 },
      status: 'Active',
    },
    {
      doctorId: 'DOC-2026-0004',
      userId: null,
      fullName: 'Dr. Rajeshwar Rao',
      gender: 'Male',
      profileImage: '',
      specialization: 'Joint Replacement & Trauma',
      qualification: 'MBBS, MS (Orthopedics)',
      experience: 16,
      phone: '+91 98450 10014',
      email: 'rajeshwar.rao@medicare.local',
      departmentId: deptMap['Orthopedics']._id,
      consultationFee: 1000,
      availability: { days: ['Mon', 'Wed', 'Fri', 'Sat'], startTime: '10:00', endTime: '17:00', slotDurationMinutes: 30 },
      status: 'Active',
    },
    {
      doctorId: 'DOC-2026-0005',
      userId: null,
      fullName: 'Dr. Ananya Bose',
      gender: 'Female',
      profileImage: '',
      specialization: 'Internal Medicine & Diabetes',
      qualification: 'MBBS, MD (General Medicine)',
      experience: 10,
      phone: '+91 98450 10015',
      email: 'ananya.bose@medicare.local',
      departmentId: deptMap['General Medicine']._id,
      consultationFee: 700,
      availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startTime: '08:30', endTime: '16:00', slotDurationMinutes: 30 },
      status: 'Active',
    },
    {
      doctorId: 'DOC-2026-0006',
      userId: null,
      fullName: 'Dr. Farhan Siddiqui',
      gender: 'Male',
      profileImage: '',
      specialization: 'Emergency & Acute Trauma',
      qualification: 'MBBS, MD (Emergency Medicine)',
      experience: 8,
      phone: '+91 98450 10016',
      email: 'farhan.s@medicare.local',
      departmentId: deptMap['Emergency Medicine']._id,
      consultationFee: 950,
      availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], startTime: '00:00', endTime: '23:30', slotDurationMinutes: 30 },
      status: 'Active',
    },
  ];

  const doctors: any[] = [];
  for (const docData of doctorsSeed) {
    const created = await repo.create('doctors', docData);
    doctors.push(created);
    await repo.updateById('departments', docData.departmentId, {
      $push: { assignedDoctors: created._id },
    });
  }

  // 4. Create Synthetic Patients
  const today = new Date();
  const daysAgo = (n: number) => new Date(today.getTime() - n * 86400000).toISOString();
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const todayStr = ymd(today);
  const tomorrowStr = ymd(new Date(today.getTime() + 86400000));

  const patientsSeed = [
    {
      patientId: 'PAT-2026-0001',
      userId: userMap['patient.demo@medicare.local']._id,
      fullName: 'Aarav Patel',
      dateOfBirth: '1986-04-12',
      gender: 'Male',
      bloodGroup: 'O+',
      phone: '+91 98450 20001',
      email: 'patient.demo@medicare.local',
      address: '14 Indiranagar 2nd Stage, Bengaluru',
      emergencyContact: { name: 'Neha Patel', relationship: 'Spouse', phone: '+91 98450 20091' },
      allergies: ['Penicillin'],
      medicalConditions: ['Hypertension'],
      registrationDate: daysAgo(12),
      isArchived: false,
    },
    {
      patientId: 'PAT-2026-0002',
      userId: null,
      fullName: 'Lakshmi Venkatesh',
      dateOfBirth: '1972-11-28',
      gender: 'Female',
      bloodGroup: 'B+',
      phone: '+91 98450 20002',
      email: 'lakshmi.v@example.test',
      address: '88 Koramangala 4th Block, Bengaluru',
      emergencyContact: { name: 'Suresh Venkatesh', relationship: 'Son', phone: '+91 98450 20092' },
      allergies: ['Sulfa drugs'],
      medicalConditions: ['Type 2 Diabetes', 'Dyslipidemia'],
      registrationDate: daysAgo(8),
      isArchived: false,
    },
    {
      patientId: 'PAT-2026-0003',
      userId: null,
      fullName: 'Rohan Malhotra',
      dateOfBirth: '1994-07-05',
      gender: 'Male',
      bloodGroup: 'A+',
      phone: '+91 98450 20003',
      email: 'rohan.m@example.test',
      address: '21 Whitefield Main Rd, Bengaluru',
      emergencyContact: { name: 'Anita Malhotra', relationship: 'Mother', phone: '+91 98450 20093' },
      allergies: [],
      medicalConditions: ['Migraine'],
      registrationDate: daysAgo(5),
      isArchived: false,
    },
    {
      patientId: 'PAT-2026-0004',
      userId: null,
      fullName: 'Diya Krishnan',
      dateOfBirth: '2019-02-19',
      gender: 'Female',
      bloodGroup: 'AB+',
      phone: '+91 98450 20004',
      email: 'krishnan.family@example.test',
      address: '5 Jayanagar 3rd Block, Bengaluru',
      emergencyContact: { name: 'Arvind Krishnan', relationship: 'Father', phone: '+91 98450 20094' },
      allergies: ['Dust mites'],
      medicalConditions: ['Seasonal Asthma'],
      registrationDate: daysAgo(3),
      isArchived: false,
    },
    {
      patientId: 'PAT-2026-0005',
      userId: null,
      fullName: 'Mohammed Imran',
      dateOfBirth: '1965-09-14',
      gender: 'Male',
      bloodGroup: 'O-',
      phone: '+91 98450 20005',
      email: 'm.imran@example.test',
      address: '109 Malleswaram 8th Cross, Bengaluru',
      emergencyContact: { name: 'Zoya Imran', relationship: 'Daughter', phone: '+91 98450 20095' },
      allergies: ['Aspirin'],
      medicalConditions: ['Coronary Artery Disease'],
      registrationDate: daysAgo(1),
      isArchived: false,
    },
    {
      patientId: 'PAT-2026-0006',
      userId: null,
      fullName: 'Sunita Deshpande',
      dateOfBirth: '1980-01-30',
      gender: 'Female',
      bloodGroup: 'A-',
      phone: '+91 98450 20006',
      email: 'sunita.d@example.test',
      address: '72 HSR Layout Sector 2, Bengaluru',
      emergencyContact: { name: 'Prakash Deshpande', relationship: 'Husband', phone: '+91 98450 20096' },
      allergies: [],
      medicalConditions: ['Osteoarthritis'],
      registrationDate: today.toISOString(),
      isArchived: false,
    },
  ];

  const patients: any[] = [];
  for (const p of patientsSeed) {
    patients.push(await repo.create('patients', p));
  }

  // 5. Create Wards, Rooms, Beds (covering all 7 ward types)
  const wardsSeed = [
    { wardName: 'Cardiology ICU-A', wardType: 'ICU', description: 'Critical cardiac monitoring with ventilator bays', dailyCharge: 6500 },
    { wardName: 'General Medicine Wing B', wardType: 'General Ward', description: 'Multi-bed general inpatient recovery ward', dailyCharge: 1500 },
    { wardName: 'Emergency Trauma Bay', wardType: 'Emergency Ward', description: 'Acute stabilization and observation beds', dailyCharge: 3500 },
    { wardName: 'Executive Private Suites', wardType: 'Private Room', description: 'Single occupancy suites with attendant lounge', dailyCharge: 5000 },
    { wardName: 'Semi-Private Twin Wing', wardType: 'Semi-Private Room', description: 'Twin-sharing inpatient rooms', dailyCharge: 2800 },
    { wardName: 'Rainbow Pediatric Ward', wardType: 'Pediatric Ward', description: 'Child-friendly monitored care ward', dailyCharge: 2200 },
    { wardName: 'Lotus Maternity Suite', wardType: 'Maternity Ward', description: 'Postnatal and obstetric recovery suites', dailyCharge: 3800 },
  ];

  const wards: any[] = [];
  const rooms: any[] = [];
  const beds: any[] = [];

  for (let wIdx = 0; wIdx < wardsSeed.length; wIdx++) {
    const ward = await repo.create('wards', { ...wardsSeed[wIdx], status: 'Active' });
    wards.push(ward);
    const room = await repo.create('rooms', {
      roomNumber: `R-${wIdx + 1}01`,
      wardId: ward._id,
      roomType: ward.wardType,
      capacity: 3,
      status: 'Active',
    });
    rooms.push(room);
    for (let b = 1; b <= 3; b++) {
      const bed = await repo.create('beds', {
        bedNumber: `${ward.wardName.slice(0, 3).toUpperCase()}-${wIdx + 1}0${b}`,
        roomId: room._id,
        wardId: ward._id,
        bedStatus: wIdx === 4 && b === 3 ? 'Maintenance' : 'Available',
        currentAdmissionId: null,
      });
      beds.push(bed);
    }
  }

  // 6. Create Active Admissions & lock their beds
  const adm1 = await repo.create('admissions', {
    admissionId: 'ADM-2026-0001',
    patientId: patients[4]._id,
    doctorId: doctors[0]._id,
    wardId: wards[0]._id,
    roomId: rooms[0]._id,
    bedId: beds[0]._id,
    admissionDate: daysAgo(2),
    diagnosis: 'Acute Coronary Syndrome — Telemetry Monitoring',
    treatmentNotes: 'Dual antiplatelet therapy, continuous ECG monitoring, serial troponins.',
    isEmergency: true,
    nursingNotes: [
      { note: 'Patient stable overnight, chest pain resolved after nitroglycerin drip.', recordedBy: 'Meera Joseph', recordedAt: daysAgo(1) },
    ],
    vitalsLogs: [
      { bloodPressure: '128/82', pulse: '76', temperature: '98.4°F', spo2: '98%', respiratoryRate: '16', recordedBy: 'Meera Joseph', recordedAt: daysAgo(0) },
    ],
    admissionStatus: 'Admitted',
  });
  await repo.updateById('beds', beds[0]._id, { bedStatus: 'Occupied', currentAdmissionId: adm1._id });

  const adm2 = await repo.create('admissions', {
    admissionId: 'ADM-2026-0002',
    patientId: patients[1]._id,
    doctorId: doctors[4]._id,
    wardId: wards[3]._id,
    roomId: rooms[3]._id,
    bedId: beds[9]._id,
    admissionDate: daysAgo(3),
    diagnosis: 'Uncontrolled Hyperglycemia & Dehydration',
    treatmentNotes: 'IV fluids, basal-bolus insulin titration, diabetic diet plan.',
    isEmergency: false,
    nursingNotes: [
      { note: 'Fasting blood glucose improved to 138 mg/dL. Oral intake good.', recordedBy: 'Meera Joseph', recordedAt: daysAgo(0) },
    ],
    vitalsLogs: [
      { bloodPressure: '132/84', pulse: '80', temperature: '98.6°F', spo2: '99%', respiratoryRate: '18', recordedBy: 'Meera Joseph', recordedAt: daysAgo(0) },
    ],
    admissionStatus: 'Admitted',
  });
  await repo.updateById('beds', beds[9]._id, { bedStatus: 'Occupied', currentAdmissionId: adm2._id });

  // 7. Create Appointments (Today + Upcoming + Completed)
  const apptsSeed = [
    {
      appointmentId: 'APT-2026-0001',
      patientId: patients[0]._id,
      doctorId: doctors[0]._id,
      departmentId: deptMap['Cardiology']._id,
      appointmentDate: todayStr,
      startTime: '10:00',
      endTime: '10:30',
      reason: 'Routine hypertension follow-up & ECG review',
      isEmergency: false,
      status: 'Checked In',
    },
    {
      appointmentId: 'APT-2026-0002',
      patientId: patients[2]._id,
      doctorId: doctors[1]._id,
      departmentId: deptMap['Neurology']._id,
      appointmentDate: todayStr,
      startTime: '11:00',
      endTime: '11:30',
      reason: 'Recurring migraine evaluation',
      isEmergency: false,
      status: 'Confirmed',
    },
    {
      appointmentId: 'APT-2026-0003',
      patientId: patients[3]._id,
      doctorId: doctors[2]._id,
      departmentId: deptMap['Pediatrics']._id,
      appointmentDate: todayStr,
      startTime: '14:00',
      endTime: '14:30',
      reason: 'Pediatric asthma inhaler adjustment',
      isEmergency: false,
      status: 'Pending',
    },
    {
      appointmentId: 'APT-2026-0004',
      patientId: patients[5]._id,
      doctorId: doctors[3]._id,
      departmentId: deptMap['Orthopedics']._id,
      appointmentDate: todayStr,
      startTime: '15:30',
      endTime: '16:00',
      reason: 'Right knee pain & X-ray review',
      isEmergency: false,
      status: 'Confirmed',
    },
    {
      appointmentId: 'APT-2026-0005',
      patientId: patients[0]._id,
      doctorId: doctors[4]._id,
      departmentId: deptMap['General Medicine']._id,
      appointmentDate: tomorrowStr,
      startTime: '09:30',
      endTime: '10:00',
      reason: 'Annual preventive health check',
      isEmergency: false,
      status: 'Confirmed',
    },
    {
      appointmentId: 'APT-2026-0006',
      patientId: patients[1]._id,
      doctorId: doctors[0]._id,
      departmentId: deptMap['Cardiology']._id,
      appointmentDate: ymd(new Date(today.getTime() - 2 * 86400000)),
      startTime: '11:00',
      endTime: '11:30',
      reason: 'Pre-admission cardiac clearance',
      isEmergency: false,
      status: 'Completed',
    },
  ];
  const appointments: any[] = [];
  for (const a of apptsSeed) {
    appointments.push(await repo.create('appointments', a));
  }

  // 8. Consultations & Prescriptions
  const consult1 = await repo.create('consultations', {
    consultationId: 'CON-2026-0001',
    patientId: patients[0]._id,
    doctorId: doctors[0]._id,
    appointmentId: appointments[0]._id,
    symptoms: 'Mild occipital headache in mornings, occasional fatigue',
    complaints: 'Elevated home BP readings (~145/92 mmHg)',
    diagnosis: 'Essential Hypertension (Stage 1)',
    clinicalNotes: 'Heart sounds S1 S2 normal, no murmurs, lungs clear bilaterally.',
    treatmentPlan: 'Start Telmisartan 40mg OD, low sodium DASH diet, daily BP log.',
    vitals: { bloodPressure: '142/90', pulse: '78', temperature: '98.2°F', spo2: '99%', weight: '76 kg' },
    followUpDate: ymd(new Date(today.getTime() + 14 * 86400000)),
    consultationDate: daysAgo(1),
  });

  await repo.create('prescriptions', {
    prescriptionId: 'RX-2026-0001',
    patientId: patients[0]._id,
    doctorId: doctors[0]._id,
    consultationId: consult1._id,
    diagnosis: 'Essential Hypertension (Stage 1)',
    medicines: [
      { medicineName: 'Telmisartan 40mg', dosage: '40 mg', frequency: 'Once daily (Morning)', duration: '30 days', instructions: 'Take after breakfast' },
      { medicineName: 'Atorvastatin 10mg', dosage: '10 mg', frequency: 'Once daily (Night)', duration: '30 days', instructions: 'Take after dinner' },
    ],
    dosage: '40 mg / 10 mg',
    frequency: 'Daily',
    duration: '30 days',
    instructions: 'Monitor blood pressure twice weekly and restrict sodium intake.',
    followUpDate: ymd(new Date(today.getTime() + 14 * 86400000)),
    dispensed: false,
    prescriptionDate: daysAgo(1),
  });

  // 9. Medicines & Batches (including low stock and expiring soon for alerts!)
  const medicinesSeed = [
    { medicineId: 'MED-001', medicineName: 'Telmisartan 40mg', genericName: 'Telmisartan', category: 'Antihypertensive', manufacturer: 'Sun Pharma', supplierName: 'MedLine Distributors', minimumStock: 50, qty: 180, purchasePrice: 4.5, sellingPrice: 8.0, expDays: 240 },
    { medicineId: 'MED-002', medicineName: 'Atorvastatin 10mg', genericName: 'Atorvastatin Calcium', category: 'Statins', manufacturer: 'Cipla Ltd', supplierName: 'MedLine Distributors', minimumStock: 60, qty: 145, purchasePrice: 3.2, sellingPrice: 6.5, expDays: 310 },
    { medicineId: 'MED-003', medicineName: 'Amoxicillin 500mg', genericName: 'Amoxicillin Trihydrate', category: 'Antibiotic', manufacturer: 'Dr. Reddy Labs', supplierName: 'Apex Pharma Supply', minimumStock: 80, qty: 24, purchasePrice: 5.0, sellingPrice: 9.5, expDays: 180 }, // LOW STOCK
    { medicineId: 'MED-004', medicineName: 'Insulin Glargine Pen', genericName: 'Insulin Glargine', category: 'Antidiabetic', manufacturer: 'Sanofi', supplierName: 'ColdChain Meds', minimumStock: 25, qty: 12, purchasePrice: 420, sellingPrice: 560, expDays: 20 }, // LOW STOCK + EXPIRING SOON
    { medicineId: 'MED-005', medicineName: 'Paracetamol 650mg', genericName: 'Acetaminophen', category: 'Analgesic', manufacturer: 'Micro Labs', supplierName: 'Apex Pharma Supply', minimumStock: 100, qty: 420, purchasePrice: 1.1, sellingPrice: 2.5, expDays: 400 },
    { medicineId: 'MED-006', medicineName: 'Salbutamol Inhaler 100mcg', genericName: 'Salbutamol Sulfate', category: 'Respiratory', manufacturer: 'Cipla Ltd', supplierName: 'MedLine Distributors', minimumStock: 30, qty: 0, purchasePrice: 110, sellingPrice: 165, expDays: 150 }, // OUT OF STOCK
  ];

  const medsCreated: any[] = [];
  const batchesCreated: any[] = [];
  for (let i = 0; i < medicinesSeed.length; i++) {
    const m = medicinesSeed[i];
    const med = await repo.create('medicines', {
      medicineId: m.medicineId,
      medicineName: m.medicineName,
      genericName: m.genericName,
      category: m.category,
      manufacturer: m.manufacturer,
      supplierName: m.supplierName,
      minimumStock: m.minimumStock,
      status: 'Active',
    });
    medsCreated.push(med);
    const batch = await repo.create('medicine_batches', {
      medicineId: med._id,
      batchNumber: `BCH-2026-0${i + 1}`,
      expiryDate: new Date(today.getTime() + m.expDays * 86400000).toISOString(),
      purchasePrice: m.purchasePrice,
      sellingPrice: m.sellingPrice,
      quantity: m.qty,
      supplierId: m.supplierName,
    });
    batchesCreated.push(batch);
  }

  await repo.create('pharmacy_sales', {
    saleId: 'SAL-2026-0001',
    patientId: patients[0]._id,
    prescriptionId: null,
    medicines: [
      {
        medicineId: medsCreated[0]._id,
        batchId: batchesCreated[0]._id,
        medicineName: medsCreated[0].medicineName,
        batchNumber: batchesCreated[0].batchNumber,
        quantity: 30,
        unitPrice: 8,
        subtotal: 240,
      },
    ],
    totalAmount: 240,
    paymentStatus: 'Paid',
    saleDate: daysAgo(1),
  });

  // 10. Laboratory Tests & Reports
  const lab1 = await repo.create('laboratory_tests', {
    testId: 'LAB-2026-0001',
    patientId: patients[0]._id,
    doctorId: doctors[0]._id,
    testName: 'Complete Lipid Profile',
    testCategory: 'Blood Tests',
    price: 850,
    sampleCollectedAt: daysAgo(1),
    sampleCollectedBy: 'Sneha Iyer',
    testStatus: 'Approved',
    orderedDate: daysAgo(2),
  });

  await repo.create('laboratory_reports', {
    reportId: 'REP-2026-0001',
    testId: lab1._id,
    patientId: patients[0]._id,
    result: 'Total Cholesterol: 204 mg/dL | LDL: 128 mg/dL | HDL: 46 mg/dL | Triglycerides: 148 mg/dL',
    referenceRange: 'Total < 200 mg/dL, LDL < 100 mg/dL, HDL > 40 mg/dL',
    interpretation: 'Borderline high LDL cholesterol. Recommend statin therapy and dietary modification.',
    reportFile: '',
    isApproved: true,
    approvedBy: userMap['lab.demo@medicare.local']._id,
    approvedByName: 'Sneha Iyer (Demo Lab Tech)',
    approvedAt: daysAgo(1),
    reportDate: daysAgo(1),
  });

  await repo.create('laboratory_tests', {
    testId: 'LAB-2026-0002',
    patientId: patients[4]._id,
    doctorId: doctors[0]._id,
    testName: 'High-Sensitivity Troponin I',
    testCategory: 'Blood Tests',
    price: 1600,
    sampleCollectedAt: today.toISOString(),
    sampleCollectedBy: 'Sneha Iyer',
    testStatus: 'Processing',
    orderedDate: today.toISOString(),
  });

  await repo.create('laboratory_tests', {
    testId: 'LAB-2026-0003',
    patientId: patients[5]._id,
    doctorId: doctors[3]._id,
    testName: 'Digital Knee X-Ray (AP & Lateral)',
    testCategory: 'X-Ray',
    price: 900,
    testStatus: 'Ordered',
    orderedDate: today.toISOString(),
  });

  // 11. Invoices & Payments
  const inv1 = await repo.create('invoices', {
    invoiceId: 'INV-2026-0001',
    patientId: patients[0]._id,
    admissionId: null,
    items: [
      { category: 'Consultation Charges', description: 'Cardiology OPD Consultation - Dr. Arjun Nair', quantity: 1, unitPrice: 1200, amount: 1200 },
      { category: 'Laboratory Charges', description: 'Complete Lipid Profile', quantity: 1, unitPrice: 850, amount: 850 },
      { category: 'Pharmacy Charges', description: 'Telmisartan 40mg (30 tabs)', quantity: 1, unitPrice: 240, amount: 240 },
    ],
    subtotal: 2290,
    discount: 90,
    taxRate: 5,
    tax: 110,
    totalAmount: 2310,
    paidAmount: 2310,
    balanceAmount: 0,
    paymentStatus: 'Paid',
    invoiceDate: today.toISOString(),
  });

  await repo.create('payments', {
    paymentId: 'PAY-2026-0001',
    invoiceId: inv1._id,
    patientId: patients[0]._id,
    amount: 2310,
    paymentMethod: 'UPI',
    transactionReference: 'UPI-202612109912',
    paymentStatus: 'Paid',
    notes: 'Full OPD settlement',
    paymentDate: today.toISOString(),
  });

  const inv2 = await repo.create('invoices', {
    invoiceId: 'INV-2026-0002',
    patientId: patients[4]._id,
    admissionId: adm1._id,
    items: [
      { category: 'Admission Charges', description: 'ICU Emergency Admission Fee', quantity: 1, unitPrice: 2500, amount: 2500 },
      { category: 'Room Charges', description: 'Cardiology ICU-A (2 Days)', quantity: 2, unitPrice: 6500, amount: 13000 },
      { category: 'Laboratory Charges', description: 'High-Sensitivity Troponin I & ECG', quantity: 1, unitPrice: 1600, amount: 1600 },
    ],
    subtotal: 17100,
    discount: 500,
    taxRate: 5,
    tax: 830,
    totalAmount: 17430,
    paidAmount: 10000,
    balanceAmount: 7430,
    paymentStatus: 'Partially Paid',
    invoiceDate: daysAgo(1),
  });

  await repo.create('payments', {
    paymentId: 'PAY-2026-0002',
    invoiceId: inv2._id,
    patientId: patients[4]._id,
    amount: 10000,
    paymentMethod: 'Credit Card',
    transactionReference: 'CC-ADV-88241',
    paymentStatus: 'Partially Paid',
    notes: 'ICU Admission advance deposit',
    paymentDate: daysAgo(1),
  });

  await repo.create('invoices', {
    invoiceId: 'INV-2026-0003',
    patientId: patients[1]._id,
    admissionId: adm2._id,
    items: [
      { category: 'Room Charges', description: 'Executive Private Suite (3 Days)', quantity: 3, unitPrice: 5000, amount: 15000 },
      { category: 'Consultation Charges', description: 'Internal Medicine Inpatient Rounds', quantity: 3, unitPrice: 700, amount: 2100 },
    ],
    subtotal: 17100,
    discount: 0,
    taxRate: 5,
    tax: 855,
    totalAmount: 17955,
    paidAmount: 0,
    balanceAmount: 17955,
    paymentStatus: 'Pending',
    invoiceDate: today.toISOString(),
  });

  // 12. Staff & Attendance
  const staffSeed = [
    { employeeId: 'EMP-2026-001', fullName: 'Dr. Arjun Nair', category: 'Doctors', designation: 'Senior Interventional Cardiologist', departmentId: deptMap['Cardiology']._id, phone: '+91 98450 10003', email: 'doctor.demo@medicare.local', salary: 240000, shift: 'Morning', employmentStatus: 'Active', profileImage: '/src/assets/images/doctor_avatar_cardiology_1796895987860.jpg' },
    { employeeId: 'EMP-2026-002', fullName: 'Meera Joseph', category: 'Nurses', designation: 'ICU Head Nurse', departmentId: deptMap['Cardiology']._id, phone: '+91 98450 10007', email: 'nurse.demo@medicare.local', salary: 58000, shift: 'Morning', employmentStatus: 'Active' },
    { employeeId: 'EMP-2026-003', fullName: 'Kavya Reddy', category: 'Receptionists', designation: 'Front Desk Coordinator', departmentId: deptMap['General Medicine']._id, phone: '+91 98450 10006', email: 'reception.demo@medicare.local', salary: 34000, shift: 'Morning', employmentStatus: 'Active' },
    { employeeId: 'EMP-2026-004', fullName: 'Rohan Kulkarni', category: 'Pharmacists', designation: 'Chief Clinical Pharmacist', departmentId: deptMap['General Medicine']._id, phone: '+91 98450 10008', email: 'pharmacy.demo@medicare.local', salary: 62000, shift: 'Morning', employmentStatus: 'Active' },
    { employeeId: 'EMP-2026-005', fullName: 'Sneha Iyer', category: 'Laboratory Technicians', designation: 'Senior Pathology Technician', departmentId: deptMap['Radiology']._id, phone: '+91 98450 10009', email: 'lab.demo@medicare.local', salary: 52000, shift: 'Morning', employmentStatus: 'Active' },
    { employeeId: 'EMP-2026-006', fullName: 'Vikram Deshmukh', category: 'Accountants', designation: 'Hospital Finance Manager', departmentId: deptMap['General Medicine']._id, phone: '+91 98450 10010', email: 'accounts.demo@medicare.local', salary: 78000, shift: 'Morning', employmentStatus: 'Active' },
  ];

  for (const s of staffSeed) {
    const createdStaff = await repo.create('staff', {
      ...s,
      joiningDate: daysAgo(180),
      isAvailable: true,
    });
    await repo.create('attendance', {
      employeeId: createdStaff._id,
      attendanceDate: todayStr,
      checkIn: '08:50',
      checkOut: '',
      attendanceStatus: 'Present',
    });
  }

  // 13. Initial Notifications
  const notifSeed = [
    { targetRoles: ['Super Admin', 'Hospital Admin', 'Pharmacist'], title: 'Out of Stock Alert', message: 'Salbutamol Inhaler 100mcg has reached 0 units in pharmacy inventory.', notificationType: 'Low Medicine Stock' },
    { targetRoles: ['Super Admin', 'Hospital Admin', 'Pharmacist'], title: 'Medicine Expiring Soon', message: 'Insulin Glargine Pen (Batch BCH-2026-04) expires within 30 days and is below minimum stock.', notificationType: 'Medicine Expiry' },
    { targetRoles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist'], title: 'Patient Checked In', message: 'Aarav Patel (PAT-2026-0001) checked in for Cardiology OPD with Dr. Arjun Nair.', notificationType: 'Appointment Confirmation' },
    { targetRoles: ['Super Admin', 'Hospital Admin', 'Accountant'], title: 'Payment Received', message: 'UPI payment of ₹2,310 received for Invoice INV-2026-0001.', notificationType: 'Payment Received' },
    { userId: userMap['patient.demo@medicare.local']._id, targetRoles: ['Patient'], title: 'Laboratory Report Ready', message: 'Your Complete Lipid Profile report (REP-2026-0001) has been approved and is ready to download.', notificationType: 'Laboratory Report Completed' },
  ];
  for (const n of notifSeed) {
    await repo.create('notifications', { ...n, isRead: false });
  }
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}
