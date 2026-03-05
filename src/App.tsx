import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, LayoutDashboard, Printer, Search, Settings, Users } from 'lucide-react'
import jsPDF from 'jspdf'

type Student = {
  id: string
  name: string
  fatherName: string
  motherName: string
  mobile: string
  address: string
  dob: string
  age: number
  className: string
  section: string
  admissionDate: string
  photo?: string
  rte: boolean
}

type FeeReminderStudent = {
  id: string
  name: string
  className: string
  section: string
  fatherName: string
  parentMobile: string
  whatsapp: string
  monthlyFee: number
  dueDate: string
  status: 'Paid' | 'Unpaid'
  lateFee: number
}

type FeeStructure = {
  monthlyFee: number
  admissionFee: number
  examFee: number
  otherCharges: number
}

type FeePayment = {
  id: string
  studentId: string
  date: string
  method: 'Cash' | 'UPI' | 'Bank' | 'Card'
  status: 'Paid' | 'Pending' | 'Partial'
  amountPaid: number
  breakdown: FeeStructure
  paymentFor: string
  signedBy: string
}

type AttendanceRecord = {
  date: string
  className: string
  records: { studentId: string; present: boolean }[]
}

type SchoolProfile = {
  name: string
  address: string
  email: string
  phone: string
  logoUrl: string
}

const STORAGE_KEYS = {
  students: 'school_students',
  fees: 'school_fees',
  attendance: 'school_attendance',
  profile: 'school_profile',
  feeStructure: 'school_fee_structure',
  receiptCounter: 'school_receipt_counter',
  resetFlag: 'school_reset_fees_done',
  feeReminders: 'school_fee_reminders',
  noticeBoard: 'school_notice_board',
  smsConfig: 'school_sms_config',
}

const defaultProfile: SchoolProfile = {
  name: 'Brotherhood Academy',
  address:
    'Near Khajoor Wali Masjid, Wazirbagh Mohallah, Saadatganj, Lucknow, Uttar Pradesh 226003',
  email: '',
  phone: '9936062971',
  logoUrl: '/uploads/1000053175.png',
}

const defaultFeeStructure: FeeStructure = {
  monthlyFee: 1200,
  admissionFee: 3000,
  examFee: 800,
  otherCharges: 200,
}

const academicSession = '2025 - 2026'
const fallbackPhone = '9936062971'

const classes = ['Nursery', 'KG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
const sections = ['A', 'B', 'C']

const generateId = () => `BA-${Math.floor(100000 + Math.random() * 900000)}`

const getNextReceiptId = () => {
  const current = Number(localStorage.getItem(STORAGE_KEYS.receiptCounter) || 0)
  const next = current + 1
  localStorage.setItem(STORAGE_KEYS.receiptCounter, String(next))
  return `REC-${String(next).padStart(4, '0')}`
}

const calculateAge = (dob: string) => {
  if (!dob) return 0
  const birth = new Date(dob)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1
  return age
}

const getStored = <T,>(key: string, fallback: T): T => {
  const raw = localStorage.getItem(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

const formatFeeLabel = (key: string) => {
  const map: Record<string, string> = {
    monthlyFee: 'Monthly Fee',
    admissionFee: 'Admission Fee',
    examFee: 'Exam Fee',
    otherCharges: 'Other Charges',
  }
  return map[key] || key
}

function App() {
  const [activeSection, setActiveSection] = useState('Dashboard')
  const [students, setStudents] = useState<Student[]>([])
  const [feeReminderStudents, setFeeReminderStudents] = useState<FeeReminderStudent[]>([])
  const [noticeText, setNoticeText] = useState('')
  const [noticeTarget, setNoticeTarget] = useState('All Students')
  const [noticeClass, setNoticeClass] = useState(classes[0])
  const [noticeStudentId, setNoticeStudentId] = useState('')
  const [noticeChannel, setNoticeChannel] = useState<'WhatsApp' | 'SMS'>('WhatsApp')
  const [noticeLog, setNoticeLog] = useState<string[]>([])
  const [smsConfig, setSmsConfig] = useState({ provider: 'Fast2SMS', apiKey: '', senderId: '' })
  const [feeStructure, setFeeStructure] = useState<FeeStructure>(defaultFeeStructure)
  const [payments, setPayments] = useState<FeePayment[]>([])
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([])
  const [profile, setProfile] = useState<SchoolProfile>(defaultProfile)
  const [query, setQuery] = useState('')
  const [showStudentModal, setShowStudentModal] = useState(false)
  const [editingStudent, setEditingStudent] = useState<Student | null>(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showReceipt, setShowReceipt] = useState<FeePayment | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showIdCard, setShowIdCard] = useState<Student | null>(null)
  const [showIdCardBatch, setShowIdCardBatch] = useState(false)
  const [idCardClass, setIdCardClass] = useState(classes[0])
  const [login, setLogin] = useState({ username: '', password: '' })
  const [loggedIn, setLoggedIn] = useState(() => localStorage.getItem('school_admin') === 'true')
  const [attendanceClass, setAttendanceClass] = useState(classes[0])
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10))
  const [feeForm, setFeeForm] = useState({
    studentId: '',
    method: 'Cash',
    status: 'Paid',
    amountPaid: '',
    paymentFor: 'Monthly Tuition Fee',
    signedBy: 'MOHD YUNUS',
  })
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const receiptRef = useRef<HTMLDivElement | null>(null)
  const idCardRef = useRef<HTMLDivElement | null>(null)
  const idCardBatchRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setStudents(getStored(STORAGE_KEYS.students, []))
    setPayments(getStored(STORAGE_KEYS.fees, []))
    setAttendance(getStored(STORAGE_KEYS.attendance, []))
    setProfile(getStored(STORAGE_KEYS.profile, defaultProfile))
    setFeeStructure(getStored(STORAGE_KEYS.feeStructure, defaultFeeStructure))
    setFeeReminderStudents(
      getStored(STORAGE_KEYS.feeReminders, [
        {
          id: 'BA-100101',
          name: 'Aisha Khan',
          className: '6',
          section: 'A',
          fatherName: 'Imran Khan',
          parentMobile: '9936062971',
          whatsapp: '9936062971',
          monthlyFee: 1000,
          dueDate: new Date().toISOString().slice(0, 10),
          status: 'Unpaid',
          lateFee: 50,
        },
      ]),
    )
    setNoticeLog(getStored(STORAGE_KEYS.noticeBoard, []))
    setSmsConfig(getStored(STORAGE_KEYS.smsConfig, { provider: 'Fast2SMS', apiKey: '', senderId: '' }))
  }, [])

  useEffect(() => {
    const resetDone = localStorage.getItem(STORAGE_KEYS.resetFlag)
    if (!resetDone) {
      setPayments([])
      localStorage.setItem(STORAGE_KEYS.fees, JSON.stringify([]))
      localStorage.setItem(STORAGE_KEYS.receiptCounter, '0')
      localStorage.setItem(STORAGE_KEYS.resetFlag, 'true')
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.students, JSON.stringify(students))
  }, [students])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.fees, JSON.stringify(payments))
  }, [payments])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.attendance, JSON.stringify(attendance))
  }, [attendance])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile))
  }, [profile])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.feeStructure, JSON.stringify(feeStructure))
  }, [feeStructure])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.feeReminders, JSON.stringify(feeReminderStudents))
  }, [feeReminderStudents])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.noticeBoard, JSON.stringify(noticeLog))
  }, [noticeLog])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.smsConfig, JSON.stringify(smsConfig))
  }, [smsConfig])

  const totals = useMemo(() => {
    const totalStudents = students.length
    const totalPaid = payments.reduce((sum, item) => sum + item.amountPaid, 0)
    const totalFee = totalStudents * (feeStructure.monthlyFee + feeStructure.examFee + feeStructure.otherCharges)
    const pending = Math.max(totalFee - totalPaid, 0)
    const rteStudents = students.filter((s) => s.rte).length
    const todayAttendance = attendance.find((item) => item.date === new Date().toISOString().slice(0, 10))
    const presentToday = todayAttendance ? todayAttendance.records.filter((r) => r.present).length : 0
    return { totalStudents, totalPaid, pending, rteStudents, presentToday }
  }, [students, payments, feeStructure, attendance])

  const reminderStats = useMemo(() => {
    const total = feeReminderStudents.length
    const paid = feeReminderStudents.filter((s) => s.status === 'Paid').length
    const pending = feeReminderStudents.filter((s) => s.status === 'Unpaid').length
    const late = feeReminderStudents.filter((s) => s.status === 'Unpaid' && s.lateFee > 0).length
    return { total, paid, pending, late }
  }, [feeReminderStudents])

  const buildReminderMessage = (student: FeeReminderStudent) => {
    const totalPayable = student.monthlyFee + (student.lateFee || 0)
    if (student.lateFee > 0) {
      return `Dear Parent,\nThe school fee for your child ${student.name}, Class ${student.className}, is overdue.\n\nOriginal Fee: ₹${student.monthlyFee}\nLate Fee: ₹${student.lateFee}\nTotal Payable: ₹${totalPayable}\n\nPlease clear the dues immediately.\n\nBrotherhood Academy`
    }
    return `Dear Parent,\nThis is a reminder from Brotherhood Academy that the school fee for your child ${student.name}, Class ${student.className}, is pending.\n\nDue Amount: ₹${totalPayable}\n\nPlease pay the fee as soon as possible to avoid further late charges.\n\nThank you.\nBrotherhood Academy`
  }

  const handleApplyLateFee = (studentId: string) => {
    setFeeReminderStudents((prev) =>
      prev.map((student) =>
        student.id === studentId
          ? { ...student, status: 'Unpaid', lateFee: 50 }
          : student,
      ),
    )
  }

  const handleSendNotice = () => {
    if (!noticeText.trim()) return
    const timestamp = new Date().toLocaleString('en-IN')
    setNoticeLog((prev) => [`${timestamp} · ${noticeTarget} · ${noticeChannel}: ${noticeText}`, ...prev])
    setNoticeText('')
  }

  const filteredStudents = useMemo(() => {
    if (!query) return students
    const search = query.toLowerCase()
    return students.filter((student) =>
      [
        student.name,
        student.fatherName,
        student.mobile,
        student.id,
        student.className,
        String(student.age),
      ]
        .join(' ')
        .toLowerCase()
        .includes(search),
    )
  }, [query, students])

  const handleAddStudent = (form: Omit<Student, 'id' | 'age'>) => {
    const age = calculateAge(form.dob)
    const newStudent: Student = { ...form, age, id: generateId() }
    setStudents((prev) => [newStudent, ...prev])
    setShowStudentModal(false)
  }

  const handleUpdateStudent = (form: Student) => {
    setStudents((prev) => prev.map((s) => (s.id === form.id ? { ...form, age: calculateAge(form.dob) } : s)))
    setEditingStudent(null)
    setShowStudentModal(false)
  }

  const handleDeleteStudent = (id: string) => {
    if (!confirm('Delete this student record?')) return
    setStudents((prev) => prev.filter((s) => s.id !== id))
    setPayments((prev) => prev.filter((p) => p.studentId !== id))
  }

  const handleLogin = () => {
    if (login.username === 'admin' && login.password === 'school123') {
      localStorage.setItem('school_admin', 'true')
      setLoggedIn(true)
      setLogin({ username: '', password: '' })
    } else {
      alert('Invalid credentials')
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('school_admin')
    setLoggedIn(false)
  }

  const handlePayment = () => {
    if (!feeForm.studentId) return
    const paid = Number(feeForm.amountPaid || 0)
    const payment: FeePayment = {
      id: getNextReceiptId(),
      studentId: feeForm.studentId,
      date: new Date().toISOString().slice(0, 10),
      method: feeForm.method as FeePayment['method'],
      status: feeForm.status as FeePayment['status'],
      amountPaid: paid,
      breakdown: feeStructure,
      paymentFor: feeForm.paymentFor,
      signedBy: feeForm.signedBy,
    }
    setPayments((prev) => [payment, ...prev])
    setShowReceipt(payment)
    setShowPaymentModal(false)
    setFeeForm({
      studentId: '',
      method: 'Cash',
      status: 'Paid',
      amountPaid: '',
      paymentFor: 'Monthly Tuition Fee',
      signedBy: 'MOHD YUNUS',
    })
  }

  const handleAttendanceSave = () => {
    const classStudents = students.filter((s) => s.className === attendanceClass)
    const record: AttendanceRecord = {
      date: attendanceDate,
      className: attendanceClass,
      records: classStudents.map((student) => ({
        studentId: student.id,
        present: true,
      })),
    }
    setAttendance((prev) => {
      const filtered = prev.filter((item) => !(item.date === attendanceDate && item.className === attendanceClass))
      return [record, ...filtered]
    })
  }

  const exportStudentsCsv = () => {
    const headers = ['Student ID', 'Name', 'Class', 'Section', 'Mobile', 'RTE']
    const rows = students.map((s) => [s.id, s.name, s.className, s.section, s.mobile, s.rte ? 'Yes' : 'No'])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'students.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const exportBackup = () => {
    const payload = { students, payments, attendance, profile, feeStructure }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'school-backup.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const importBackup = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (!reader.result) return
      try {
        const data = JSON.parse(reader.result as string)
        setStudents(data.students || [])
        setPayments(data.payments || [])
        setAttendance(data.attendance || [])
        setProfile(data.profile || defaultProfile)
        setFeeStructure(data.feeStructure || defaultFeeStructure)
      } catch {
        alert('Invalid backup file')
      }
    }
    reader.readAsText(file)
  }

  const loadImageData = (src: string) =>
    new Promise<string | null>((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0)
        resolve(canvas.toDataURL('image/png'))
      }
      img.onerror = () => resolve(null)
      img.src = src
    })

  const downloadReceiptPdf = async () => {
    if (!showReceipt) return
    const student = students.find((s) => s.id === showReceipt.studentId)
    if (!student) return
    const doc = new jsPDF('p', 'mm', 'a4')
    const logoData = await loadImageData(profile.logoUrl)
    if (logoData) {
      doc.addImage(logoData, 'PNG', 16, 12, 34, 34)
    }
    doc.setFontSize(14)
    doc.text(profile.name, 54, 22)
    doc.setFontSize(9)
    doc.text(profile.address, 54, 28)
    doc.text(`Phone: ${profile.phone || '9936062971'}`, 54, 34)
    doc.setDrawColor(20, 83, 45)
    doc.setLineWidth(0.8)
    doc.line(16, 48, 194, 48)

    doc.setFontSize(14)
    doc.text('SCHOOL FEE RECEIPT', 105, 56, { align: 'center' })
    doc.setFontSize(10)
    doc.text(`Date: ${showReceipt.date}`, 16, 64)
    doc.text(`Receipt No: ${showReceipt.id}`, 150, 64, { align: 'right' })

    doc.setFontSize(10)
    doc.text('Received From:', 16, 74)
    doc.text(student.name, 48, 74)
    doc.text(`Class: ${student.className}`, 16, 81)
    doc.text(`Section: ${student.section}`, 70, 81)
    doc.text(`Father Name: ${student.fatherName}`, 16, 88)
    doc.text(`Payment Type: ${showReceipt.method}`, 16, 95)
    doc.text(`Payment For: ${showReceipt.paymentFor}`, 16, 102)

    const tableTop = 110
    const tableLeft = 16
    const tableWidth = 178
    const rowHeight = 8
    doc.setDrawColor(220, 223, 228)
    doc.rect(tableLeft, tableTop, tableWidth, rowHeight * 6)
    doc.setFillColor(245, 247, 250)
    doc.rect(tableLeft, tableTop, tableWidth, rowHeight, 'F')
    doc.setFontSize(10)
    doc.text('Description', tableLeft + 4, tableTop + 5)
    doc.text('Amount (INR)', tableLeft + tableWidth - 4, tableTop + 5, { align: 'right' })
    doc.line(tableLeft, tableTop + rowHeight, tableLeft + tableWidth, tableTop + rowHeight)
    const rows = [
      ['Tuition Fee (Month)', showReceipt.breakdown.monthlyFee],
      ['Activity Fee', showReceipt.breakdown.admissionFee],
      ['Library Fee', showReceipt.breakdown.examFee],
      ['Transport Fee', showReceipt.breakdown.otherCharges],
    ]
    rows.forEach((row, index) => {
      const y = tableTop + rowHeight * (index + 1) + 5
      doc.text(String(row[0]), tableLeft + 4, y)
      doc.text(`INR ${row[1]}`, tableLeft + tableWidth - 4, y, { align: 'right' })
    })
    const total = rows.reduce((sum, row) => sum + Number(row[1]), 0)
    const totalY = tableTop + rowHeight * 5 + 5
    doc.text('TOTAL', tableLeft + 4, totalY)
    doc.text(`INR ${total}`, tableLeft + tableWidth - 4, totalY, { align: 'right' })

    doc.setFontSize(10)
    doc.text(`Payment Method: ${showReceipt.method}`, 16, 164)
    doc.text(`Payment Date: ${showReceipt.date}`, 150, 164, { align: 'right' })
    doc.text(`Signed By: ${showReceipt.signedBy}`, 16, 172)
    doc.setFontSize(9)
    doc.text(
      'Thank you for your payment. For any further inquiries please contact the school office.',
      16,
      184,
    )
    doc.save(`${showReceipt.id}.pdf`)
  }

  const downloadIdCardPdf = async (student: Student) => {
    const doc = new jsPDF('p', 'mm', [85.6, 54])
    const logoData = await loadImageData(profile.logoUrl)
    const photoData = student.photo ? await loadImageData(student.photo) : null
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 85.6, 18, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(9)
    doc.text(profile.name.toUpperCase(), 6, 8)
    doc.setFontSize(6.5)
    doc.text(profile.address, 6, 12)
    doc.text(`Phone: +91 ${profile.phone || fallbackPhone}`, 6, 16)
    if (logoData) doc.addImage(logoData, 'PNG', 69, 2, 14, 14)
    doc.setTextColor(15, 23, 42)
    doc.setFontSize(8)
    doc.text('STUDENT IDENTITY CARD', 42.8, 23, { align: 'center' })
    doc.setDrawColor(15, 23, 42)
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 4, 54, 'F')
    doc.setFillColor(22, 101, 52)
    doc.rect(4, 0, 3, 54, 'F')
    doc.setFillColor(250, 204, 21)
    doc.rect(7, 0, 2, 54, 'F')
    doc.setFontSize(6)
    doc.setTextColor(255, 255, 255)
    doc.text(academicSession, 2.8, 50, { angle: 90 })
    doc.setTextColor(15, 23, 42)
    doc.setDrawColor(226, 232, 240)
    doc.rect(10, 26, 18, 22)
    if (photoData) {
      doc.addImage(photoData, 'PNG', 11, 27, 16, 20)
    }
    doc.setFontSize(6.5)
    const infoX = 31
    doc.text(`Admission No: ${student.id}`, infoX, 28)
    doc.text(`Roll No: ${student.id.split('-')[1] || ''}`, infoX, 32)
    doc.text(`Student Name: ${student.name}`, infoX, 36)
    doc.text(`Class & Section: ${student.className}-${student.section}`, infoX, 40)
    doc.text(`Date of Birth: ${student.dob}`, infoX, 44)
    doc.text(`Mobile Number: ${student.mobile}`, infoX, 48)
    doc.text(`Address: ${student.address}`, infoX, 52)
    doc.setDrawColor(226, 232, 240)
    doc.line(10, 50, 75, 50)
    doc.setFontSize(6)
    doc.text('Principal Signature', 50, 53, { align: 'center' })
    doc.text('PRINCIPAL', 50, 56, { align: 'center' })
    doc.save(`${student.id}-id-card.pdf`)
  }

  const printIdCard = () => {
    if (!idCardRef.current) return
    const content = idCardRef.current.outerHTML
    const printWindow = window.open('', '', 'width=800,height=600')
    if (!printWindow) return
    printWindow.document.write(`
      <html>
        <head>
          <title>ID Card</title>
          <style>
            body { font-family: 'Inter', 'Segoe UI', sans-serif; margin: 24px; }
            .card-wrap { display: flex; justify-content: center; }
          </style>
        </head>
        <body>
          <div class="card-wrap">${content}</div>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
    printWindow.close()
  }

  const printIdCardBatch = () => {
    if (!idCardBatchRef.current) return
    const content = idCardBatchRef.current.outerHTML
    const printWindow = window.open('', '', 'width=900,height=700')
    if (!printWindow) return
    printWindow.document.write(`
      <html>
        <head>
          <title>ID Cards</title>
          <style>
            body { font-family: 'Inter', 'Segoe UI', sans-serif; margin: 24px; }
            .sheet { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          ${content}
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
    printWindow.close()
  }

  const printReceipt = () => {
    if (!receiptRef.current) return
    const content = receiptRef.current.outerHTML
    const printWindow = window.open('', '', 'width=800,height=600')
    if (!printWindow) return
    printWindow.document.write(`
      <html>
        <head>
          <title>Receipt</title>
          <style>
            body { font-family: 'Inter', 'Segoe UI', sans-serif; margin: 24px; color: #0f172a; }
            .receipt { max-width: 720px; margin: 0 auto; }
            .receipt-card { border: 1px solid #e2e8f0; padding: 20px; border-radius: 10px; }
            .receipt-header { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; }
            .receipt-title { text-transform: uppercase; letter-spacing: 0.08em; font-size: 12px; color: #475569; }
            .receipt-table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            .receipt-table th, .receipt-table td { border: 1px solid #e2e8f0; padding: 8px; font-size: 12px; }
            .receipt-table th { background: #f8fafc; text-transform: uppercase; font-size: 11px; color: #475569; }
            .receipt-meta { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; margin-top: 12px; font-size: 12px; }
            .receipt-summary { margin-top: 10px; font-size: 12px; display: flex; justify-content: space-between; }
            .receipt-divider { height: 4px; background: #1b4332; margin: 12px 0; }
          </style>
        </head>
        <body>
          <div class="receipt">${content}</div>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
    printWindow.close()
  }

  if (!loggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white shadow-lg rounded-2xl p-8 border border-slate-200">
          <div className="flex items-center gap-3 mb-6">
            <img src={profile.logoUrl} alt="School logo" className="h-20 w-20 rounded-lg object-cover" />
            <div>
              <h1 className="text-lg font-semibold text-slate-900">{profile.name}</h1>
              <p className="text-xs text-slate-500">Admin Login</p>
            </div>
          </div>
          <div className="space-y-4">
            <input
              value={login.username}
              onChange={(event) => setLogin({ ...login, username: event.target.value })}
              placeholder="Username"
              className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm"
            />
            <input
              value={login.password}
              onChange={(event) => setLogin({ ...login, password: event.target.value })}
              placeholder="Password"
              type="password"
              className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm"
            />
            <button
              onClick={handleLogin}
              className="w-full rounded-lg bg-slate-900 text-white py-2 text-sm font-semibold"
            >
              Login
            </button>
            <p className="text-xs text-slate-500 text-center">Default: admin / school123</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <img src={profile.logoUrl} alt="School logo" className="h-20 w-20 rounded-lg object-cover" />
            <div>
              <h1 className="text-xl font-semibold text-slate-900">{profile.name}</h1>
              <p className="text-xs text-slate-500">{profile.address}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
            >
              <Settings className="h-4 w-4" />
              School Settings
            </button>
            <button
              onClick={handleLogout}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6 grid lg:grid-cols-[240px_1fr] gap-6">
        <aside className="bg-white rounded-2xl border border-slate-200 p-4 h-fit">
          <nav className="space-y-2 text-sm font-medium">
            {[
              'Dashboard',
              'Student Management',
              'Fee Management',
              'Invoice & Receipt',
              'Attendance',
              'Reports',
              'Fee Reminder & Notices',
            ].map((item) => (
              <button
                key={item}
                onClick={() => setActiveSection(item)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left ${
                  activeSection === item
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item === 'Dashboard' && <LayoutDashboard className="h-4 w-4" />}
                {item === 'Student Management' && <Users className="h-4 w-4" />}
                {item === 'Fee Management' && <FileText className="h-4 w-4" />}
                {item === 'Invoice & Receipt' && <Printer className="h-4 w-4" />}
                {item === 'Attendance' && <Search className="h-4 w-4" />}
                {item === 'Reports' && <Download className="h-4 w-4" />}
                {item === 'Fee Reminder & Notices' && <FileText className="h-4 w-4" />}
                {item}
              </button>
            ))}
          </nav>
        </aside>

        <main className="space-y-6">
          {activeSection === 'Dashboard' && (
            <section className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                {[
                  { label: 'Total Students', value: totals.totalStudents },
                  { label: 'Total Fees Collected', value: `₹${totals.totalPaid.toLocaleString('en-IN')}` },
                  { label: 'Pending Fees', value: `₹${totals.pending.toLocaleString('en-IN')}` },
                  { label: 'RTE Students', value: totals.rteStudents },
                  { label: "Today's Attendance", value: totals.presentToday },
                ].map((card) => (
                  <div key={card.label} className="bg-white border border-slate-200 rounded-2xl p-4">
                    <p className="text-xs text-slate-500">{card.label}</p>
                    <p className="text-lg font-semibold text-slate-900 mt-2">{card.value}</p>
                  </div>
                ))}
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <h2 className="text-sm font-semibold text-slate-700">Fee Structure</h2>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    {Object.entries(feeStructure).map(([key, value]) => (
                      <div key={key} className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs uppercase tracking-wide text-slate-500">{formatFeeLabel(key)}</p>
                        <p className="text-base font-semibold text-slate-900">₹{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <h2 className="text-sm font-semibold text-slate-700">Quick Actions</h2>
                  <div className="mt-4 grid gap-2">
                    <button
                      onClick={() => {
                        setShowStudentModal(true)
                        setEditingStudent(null)
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Add New Student
                    </button>
                    <button
                      onClick={() => setShowPaymentModal(true)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Record Fee Payment
                    </button>
                    <button
                      onClick={exportBackup}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Backup Data
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeSection === 'Student Management' && (
            <section className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Student Management</h2>
                  <p className="text-xs text-slate-500">Manage profiles, ID cards, and admissions.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setEditingStudent(null)
                      setShowStudentModal(true)
                    }}
                    className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                  >
                    Add Student
                  </button>
                  <button
                    onClick={() => setShowIdCardBatch(true)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
                  >
                    Generate ID Cards
                  </button>
                  <button
                    onClick={exportStudentsCsv}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
                  >
                    Export CSV
                  </button>
                  <label className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold cursor-pointer">
                    Restore Backup
                    <input
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(event) => {
                        if (event.target.files?.[0]) importBackup(event.target.files[0])
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 w-full md:max-w-sm">
                    <Search className="h-4 w-4 text-slate-400" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search by name, father name, ID, class, age"
                      className="w-full text-sm outline-none"
                    />
                  </div>
                  <p className="text-xs text-slate-500">Total Students: {students.length}</p>
                </div>
                <div className="mt-4 overflow-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left">ID</th>
                        <th className="px-3 py-2 text-left">Name</th>
                        <th className="px-3 py-2 text-left">Class</th>
                        <th className="px-3 py-2 text-left">Mobile</th>
                        <th className="px-3 py-2 text-left">RTE</th>
                        <th className="px-3 py-2 text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map((student) => (
                        <tr key={student.id} className="border-b border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-700">{student.id}</td>
                          <td className="px-3 py-2">{student.name}</td>
                          <td className="px-3 py-2">{student.className}-{student.section}</td>
                          <td className="px-3 py-2">{student.mobile}</td>
                          <td className="px-3 py-2">{student.rte ? 'Yes' : 'No'}</td>
                          <td className="px-3 py-2 space-x-2">
                            <button
                              onClick={() => {
                                setEditingStudent(student)
                                setShowStudentModal(true)
                              }}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => setShowIdCard(student)}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                            >
                              ID Card
                            </button>
                            <button
                              onClick={() => handleDeleteStudent(student.id)}
                              className="text-xs font-semibold text-rose-500"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {activeSection === 'Fee Management' && (
            <section className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Fee Management</h2>
                    <p className="text-xs text-slate-500">Set fee structure and record payments.</p>
                  </div>
                  <button
                    onClick={() => setShowPaymentModal(true)}
                    className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                  >
                    Add Payment
                  </button>
                </div>
                <div className="mt-4 grid md:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded-xl p-4">
                    <h3 className="text-sm font-semibold text-slate-700">Fee Structure</h3>
                    <div className="mt-3 grid gap-3 text-sm">
                      {Object.entries(feeStructure).map(([key, value]) => (
                        <label key={key} className="flex items-center justify-between gap-2">
                          <span className="text-slate-600">{formatFeeLabel(key)}</span>
                          <input
                            type="number"
                            value={value}
                            onChange={(event) =>
                              setFeeStructure((prev) => ({ ...prev, [key]: Number(event.target.value) }))
                            }
                            className="w-32 border border-slate-200 rounded-lg px-2 py-1"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-4">
                    <h3 className="text-sm font-semibold text-slate-700">Payment Summary</h3>
                    <div className="mt-3 space-y-2 text-sm text-slate-600">
                      <p>Total Collected: ₹{totals.totalPaid.toLocaleString('en-IN')}</p>
                      <p>Pending Fees: ₹{totals.pending.toLocaleString('en-IN')}</p>
                      <p>Total Payments: {payments.length}</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 overflow-auto">
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Recent Payments</h3>
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Receipt</th>
                      <th className="px-3 py-2 text-left">Student</th>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-left">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.slice(0, 8).map((payment) => {
                      const student = students.find((s) => s.id === payment.studentId)
                      return (
                        <tr key={payment.id} className="border-b border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-700">{payment.id}</td>
                          <td className="px-3 py-2">{student?.name || 'Unknown'}</td>
                          <td className="px-3 py-2">{payment.date}</td>
                          <td className="px-3 py-2">{payment.status}</td>
                          <td className="px-3 py-2">₹{payment.amountPaid}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeSection === 'Invoice & Receipt' && (
            <section className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Invoice & Receipt</h2>
                    <p className="text-xs text-slate-500">Generate professional fee receipts.</p>
                  </div>
                  <button
                    onClick={() => setShowPaymentModal(true)}
                    className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                  >
                    Create Receipt
                  </button>
                </div>
                {showReceipt ? (
                  <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
                    <div ref={receiptRef} className="receipt-card border border-slate-200 rounded-xl p-6 bg-white">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <div className="h-20 w-20 border border-slate-200 rounded-md flex items-center justify-center">
                            <img src={profile.logoUrl} alt="logo" className="h-18 w-18 object-cover" />
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold">{profile.name}</h3>
                            <p className="text-xs text-slate-500 max-w-md">{profile.address}</p>
                            <p className="text-xs text-slate-500">Phone: {profile.phone}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Invoice</p>
                        </div>
                      </div>
                      <div className="receipt-divider" />
                      <h4 className="text-center text-lg font-semibold tracking-wide">SCHOOL FEE RECEIPT</h4>
                      <div className="receipt-meta mt-4 text-sm text-slate-700 grid md:grid-cols-2 gap-2">
                        <p>
                          Receipt No: <span className="font-semibold text-slate-900">{showReceipt.id}</span>
                        </p>
                        <p>Date: {showReceipt.date}</p>
                        <p>Student Name: {students.find((s) => s.id === showReceipt.studentId)?.name}</p>
                        <p>Class: {students.find((s) => s.id === showReceipt.studentId)?.className}</p>
                        <p>Section: {students.find((s) => s.id === showReceipt.studentId)?.section}</p>
                        <p>Father Name: {students.find((s) => s.id === showReceipt.studentId)?.fatherName}</p>
                        <p>Payment Type: {showReceipt.method}</p>
                        <p>Payment For: {showReceipt.paymentFor}</p>
                      </div>
                      <table className="receipt-table mt-4">
                        <thead>
                          <tr>
                            <th align="left">Description</th>
                            <th align="right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>Tuition Fee (Month)</td>
                            <td align="right">INR {showReceipt.breakdown.monthlyFee}</td>
                          </tr>
                          <tr>
                            <td>Activity Fee</td>
                            <td align="right">INR {showReceipt.breakdown.admissionFee}</td>
                          </tr>
                          <tr>
                            <td>Library Fee</td>
                            <td align="right">INR {showReceipt.breakdown.examFee}</td>
                          </tr>
                          <tr>
                            <td>Transport Fee</td>
                            <td align="right">INR {showReceipt.breakdown.otherCharges}</td>
                          </tr>
                          <tr>
                            <td><strong>TOTAL</strong></td>
                            <td align="right"><strong>INR {showReceipt.breakdown.monthlyFee + showReceipt.breakdown.admissionFee + showReceipt.breakdown.examFee + showReceipt.breakdown.otherCharges}</strong></td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="receipt-summary mt-6 text-xs text-slate-500">
                        <span>Payment Method: {showReceipt.method}</span>
                        <span>Payment Date: {showReceipt.date}</span>
                      </div>
                      <div className="mt-2 text-xs text-slate-500">Signed By: {showReceipt.signedBy}</div>
                      <p className="mt-4 text-xs text-slate-500">
                        Thank you for your payment. For any further inquiries please contact the school office.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <button
                        onClick={downloadReceiptPdf}
                        className="w-full rounded-lg bg-slate-900 text-white px-4 py-2 text-sm font-semibold"
                      >
                        Download PDF
                      </button>
                      <button
                        onClick={printReceipt}
                        className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold"
                      >
                        Print Receipt
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700">Find Student for Invoice</h3>
                        <p className="text-xs text-slate-500">Search student to create invoice and receipt.</p>
                      </div>
                      <button
                        onClick={() => setShowPaymentModal(true)}
                        className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                      >
                        Create Receipt
                      </button>
                    </div>
                    <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2">
                      <Search className="h-4 w-4 text-slate-400" />
                      <input
                        value={invoiceSearch}
                        onChange={(event) => setInvoiceSearch(event.target.value)}
                        placeholder="Search by student name, ID, class"
                        className="w-full text-sm outline-none"
                      />
                    </div>
                    <div className="overflow-auto max-h-64 border border-slate-200 rounded-lg">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2 text-left">Student</th>
                            <th className="px-3 py-2 text-left">Class</th>
                            <th className="px-3 py-2 text-left">ID</th>
                            <th className="px-3 py-2 text-left">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {students
                            .filter((student) => {
                              if (!invoiceSearch) return true
                              const search = invoiceSearch.toLowerCase()
                              return [student.name, student.id, student.className]
                                .join(' ')
                                .toLowerCase()
                                .includes(search)
                            })
                            .slice(0, 8)
                            .map((student) => (
                              <tr key={student.id} className="border-b border-slate-100">
                                <td className="px-3 py-2 font-medium text-slate-700">{student.name}</td>
                                <td className="px-3 py-2">{student.className}-{student.section}</td>
                                <td className="px-3 py-2">{student.id}</td>
                                <td className="px-3 py-2">
                                  <button
                                    onClick={() => {
                                      setFeeForm((prev) => ({ ...prev, studentId: student.id }))
                                      setShowPaymentModal(true)
                                    }}
                                    className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                                  >
                                    Create Invoice
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeSection === 'Attendance' && (
            <section className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Attendance</h2>
                    <p className="text-xs text-slate-500">Mark daily attendance and track monthly report.</p>
                  </div>
                  <button
                    onClick={handleAttendanceSave}
                    className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                  >
                    Save Attendance
                  </button>
                </div>
                <div className="mt-4 grid md:grid-cols-3 gap-3 text-sm">
                  <label className="flex flex-col gap-2">
                    Date
                    <input
                      type="date"
                      value={attendanceDate}
                      onChange={(event) => setAttendanceDate(event.target.value)}
                      className="border border-slate-200 rounded-lg px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-2">
                    Class
                    <select
                      value={attendanceClass}
                      onChange={(event) => setAttendanceClass(event.target.value)}
                      className="border border-slate-200 rounded-lg px-3 py-2"
                    >
                      {classes.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="mt-4 space-y-2">
                  {students
                    .filter((student) => student.className === attendanceClass)
                    .map((student) => (
                      <div key={student.id} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2">
                        <span className="text-sm">{student.name}</span>
                        <label className="flex items-center gap-2 text-xs">
                          <input type="checkbox" defaultChecked className="rounded" />
                          Present
                        </label>
                      </div>
                    ))}
                </div>
              </div>
            </section>
          )}

          {activeSection === 'Reports' && (
            <section className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <h2 className="text-lg font-semibold">Reports</h2>
                <p className="text-xs text-slate-500">Generate academic and finance reports.</p>
                <div className="mt-4 grid md:grid-cols-2 gap-4 text-sm">
                  <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                    <p>Total Students: {totals.totalStudents}</p>
                    <p>Class-wise List: {classes.length} classes</p>
                    <p>Fee Collection: ₹{totals.totalPaid.toLocaleString('en-IN')}</p>
                    <p>Pending Fees: ₹{totals.pending.toLocaleString('en-IN')}</p>
                    <p>RTE Students: {totals.rteStudents}</p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                    <button
                      onClick={exportStudentsCsv}
                      className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold"
                    >
                      Export Students (CSV)
                    </button>
                    <button
                      onClick={downloadReceiptPdf}
                      className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold"
                    >
                      Export Latest Receipt (PDF)
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeSection === 'Fee Reminder & Notices' && (
            <section className="space-y-4">
              <div className="grid md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Students', value: reminderStats.total },
                  { label: 'Fees Paid', value: reminderStats.paid },
                  { label: 'Fees Pending', value: reminderStats.pending },
                  { label: 'Late Fee Students', value: reminderStats.late },
                ].map((card) => (
                  <div key={card.label} className="bg-white border border-slate-200 rounded-2xl p-4">
                    <p className="text-xs text-slate-500">{card.label}</p>
                    <p className="text-lg font-semibold text-slate-900 mt-2">{card.value}</p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Pending Fee List</h2>
                    <p className="text-xs text-slate-500">Auto late fee of ₹50 applied if overdue.</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        feeReminderStudents
                          .filter((student) => student.status === 'Unpaid')
                          .forEach((student) => handleApplyLateFee(student.id))
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                    >
                      Apply Late Fee
                    </button>
                  </div>
                </div>
                <div className="mt-4 overflow-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left">Student</th>
                        <th className="px-3 py-2 text-left">Class</th>
                        <th className="px-3 py-2 text-left">Due Date</th>
                        <th className="px-3 py-2 text-left">Monthly Fee</th>
                        <th className="px-3 py-2 text-left">Late Fee</th>
                        <th className="px-3 py-2 text-left">Total Payable</th>
                        <th className="px-3 py-2 text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feeReminderStudents
                        .filter((student) => student.status === 'Unpaid')
                        .map((student) => {
                          const totalPayable = student.monthlyFee + (student.lateFee || 0)
                          const message = buildReminderMessage(student)
                          const whatsappLink = `https://wa.me/${student.whatsapp}?text=${encodeURIComponent(message)}`
                          return (
                            <tr key={student.id} className="border-b border-slate-100">
                              <td className="px-3 py-2 font-medium text-slate-700">{student.name}</td>
                              <td className="px-3 py-2">{student.className}-{student.section}</td>
                              <td className="px-3 py-2">{student.dueDate}</td>
                              <td className="px-3 py-2">₹{student.monthlyFee}</td>
                              <td className="px-3 py-2">₹{student.lateFee}</td>
                              <td className="px-3 py-2">₹{totalPayable}</td>
                              <td className="px-3 py-2 space-x-2">
                                <a
                                  href={whatsappLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs font-semibold text-emerald-600"
                                >
                                  WhatsApp
                                </a>
                                <button
                                  onClick={() => alert(`SMS Ready for ${student.parentMobile}:\n\n${message}`)}
                                  className="text-xs font-semibold text-slate-600"
                                >
                                  SMS
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <h3 className="text-sm font-semibold text-slate-700">Notice Broadcast</h3>
                  <div className="mt-4 grid gap-3 text-sm">
                    <textarea
                      value={noticeText}
                      onChange={(event) => setNoticeText(event.target.value)}
                      placeholder="Write a notice for parents..."
                      className="border border-slate-200 rounded-lg px-3 py-2 min-h-[120px]"
                    />
                    <div className="grid md:grid-cols-3 gap-3">
                      <label className="flex flex-col gap-2">
                        Recipients
                        <select
                          value={noticeTarget}
                          onChange={(event) => setNoticeTarget(event.target.value)}
                          className="border border-slate-200 rounded-lg px-3 py-2"
                        >
                          <option>All Students</option>
                          <option>Specific Class</option>
                          <option>Specific Student</option>
                        </select>
                      </label>
                      {noticeTarget === 'Specific Class' && (
                        <label className="flex flex-col gap-2">
                          Class
                          <select
                            value={noticeClass}
                            onChange={(event) => setNoticeClass(event.target.value)}
                            className="border border-slate-200 rounded-lg px-3 py-2"
                          >
                            {classes.map((item) => (
                              <option key={item}>{item}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      {noticeTarget === 'Specific Student' && (
                        <label className="flex flex-col gap-2">
                          Student
                          <select
                            value={noticeStudentId}
                            onChange={(event) => setNoticeStudentId(event.target.value)}
                            className="border border-slate-200 rounded-lg px-3 py-2"
                          >
                            <option value="">Select</option>
                            {feeReminderStudents.map((student) => (
                              <option key={student.id} value={student.id}>
                                {student.name} ({student.className}-{student.section})
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="flex flex-col gap-2">
                        Channel
                        <select
                          value={noticeChannel}
                          onChange={(event) => setNoticeChannel(event.target.value as 'WhatsApp' | 'SMS')}
                          className="border border-slate-200 rounded-lg px-3 py-2"
                        >
                          <option>WhatsApp</option>
                          <option>SMS</option>
                        </select>
                      </label>
                    </div>
                    <button
                      onClick={handleSendNotice}
                      className="rounded-lg bg-slate-900 text-white px-4 py-2 text-sm font-semibold"
                    >
                      Send Notice
                    </button>
                    <div className="mt-3 text-xs text-slate-500">Notice Log</div>
                    <ul className="text-xs text-slate-600 space-y-2 max-h-40 overflow-auto">
                      {noticeLog.map((item, index) => (
                        <li key={`${item}-${index}`} className="border-b border-slate-100 pb-2">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <h3 className="text-sm font-semibold text-slate-700">SMS Gateway Setup</h3>
                  <div className="mt-4 grid gap-3 text-sm">
                    <label className="flex flex-col gap-2">
                      Provider
                      <select
                        value={smsConfig.provider}
                        onChange={(event) => setSmsConfig((prev) => ({ ...prev, provider: event.target.value }))}
                        className="border border-slate-200 rounded-lg px-3 py-2"
                      >
                        <option>Fast2SMS</option>
                        <option>TextLocal</option>
                        <option>Twilio</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-2">
                      API Key
                      <input
                        value={smsConfig.apiKey}
                        onChange={(event) => setSmsConfig((prev) => ({ ...prev, apiKey: event.target.value }))}
                        className="border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2">
                      Sender ID
                      <input
                        value={smsConfig.senderId}
                        onChange={(event) => setSmsConfig((prev) => ({ ...prev, senderId: event.target.value }))}
                        className="border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </label>
                    <div className="text-xs text-slate-500">
                      API integration ready. Connect to your provider backend to send SMS.
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {showStudentModal && (
        <StudentModal
          onClose={() => {
            setShowStudentModal(false)
            setEditingStudent(null)
          }}
          onSave={editingStudent ? handleUpdateStudent : handleAddStudent}
          initialData={editingStudent}
        />
      )}

      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-semibold">Record Fee Payment</h3>
            <div className="mt-4 grid gap-3 text-sm">
              <label className="flex flex-col gap-2">
                Student
                <select
                  value={feeForm.studentId}
                  onChange={(event) => setFeeForm({ ...feeForm, studentId: event.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">Select student</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} ({student.className}-{student.section})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-2">
                Payment Method
                <select
                  value={feeForm.method}
                  onChange={(event) => setFeeForm({ ...feeForm, method: event.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option>Cash</option>
                  <option>UPI</option>
                  <option>Bank</option>
                  <option>Card</option>
                </select>
              </label>
              <label className="flex flex-col gap-2">
                Payment For
                <input
                  value={feeForm.paymentFor}
                  onChange={(event) => setFeeForm({ ...feeForm, paymentFor: event.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-2">
                Signed By
                <select
                  value={feeForm.signedBy}
                  onChange={(event) => setFeeForm({ ...feeForm, signedBy: event.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option>MOHD YUNUS</option>
                  <option>SHAHEEN BANO</option>
                </select>
              </label>
              <label className="flex flex-col gap-2">
                Payment Status
                <select
                  value={feeForm.status}
                  onChange={(event) => setFeeForm({ ...feeForm, status: event.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option>Paid</option>
                  <option>Pending</option>
                  <option>Partial</option>
                </select>
              </label>
              <label className="flex flex-col gap-2">
                Amount Paid
                <input
                  type="number"
                  value={feeForm.amountPaid}
                  onChange={(event) => setFeeForm({ ...feeForm, amountPaid: event.target.value })}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
              </label>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowPaymentModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handlePayment}
                className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
              >
                Save Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-semibold">School Settings</h3>
            <div className="mt-4 grid gap-3 text-sm">
              <label className="flex flex-col gap-2">
                School Name
                <input
                  value={profile.name}
                  onChange={(event) => setProfile((prev) => ({ ...prev, name: event.target.value }))}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-2">
                Address
                <input
                  value={profile.address}
                  onChange={(event) => setProfile((prev) => ({ ...prev, address: event.target.value }))}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-2">
                Phone
                <input
                  value={profile.phone}
                  onChange={(event) => setProfile((prev) => ({ ...prev, phone: event.target.value }))}
                  className="border border-slate-200 rounded-lg px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-2">
                Update Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    const reader = new FileReader()
                    reader.onload = () => {
                      if (reader.result) setProfile((prev) => ({ ...prev, logoUrl: reader.result as string }))
                    }
                    reader.readAsDataURL(file)
                  }}
                />
              </label>
              <div className="flex gap-2">
                <button onClick={exportBackup} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold">
                  Backup Data
                </button>
                <label className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold cursor-pointer">
                  Restore Data
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files?.[0]) importBackup(event.target.files[0])
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button onClick={() => setShowSettings(false)} className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showIdCard && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md">
            <div
              ref={idCardRef}
              className="w-[320px] h-[504px] mx-auto rounded-3xl overflow-hidden border border-slate-200 bg-white"
            >
              <div className="relative h-[140px] bg-slate-900 text-white px-6 py-6">
                <div className="flex items-start gap-4">
                  <div className="h-16 w-16 bg-white rounded-xl overflow-hidden">
                    <img src={profile.logoUrl} alt="logo" className="h-full w-full object-cover" />
                  </div>
                  <div className="flex-1 text-center">
                    <p className="text-sm uppercase tracking-[0.3em] font-semibold">BROTHERHOOD ACADEMY</p>
                    <p className="text-[11px] leading-snug mt-2">
                      {profile.address}
                    </p>
                    <p className="text-[11px] mt-1">Phone: +91 {profile.phone || fallbackPhone}</p>
                  </div>
                </div>
              </div>
              <div className="flex h-[364px]">
                <div className="w-6 bg-gradient-to-b from-slate-900 via-emerald-600 to-yellow-400 text-white">
                  <div className="h-full flex items-end justify-center pb-4">
                    <span className="text-[11px] tracking-widest rotate-180 [writing-mode:vertical-rl]">
                      {academicSession}
                    </span>
                  </div>
                </div>
                <div className="flex-1 px-6 py-5 relative">
                  <p className="text-center text-sm font-semibold text-slate-700">STUDENT IDENTITY CARD</p>
                  <p className="text-center text-xs text-slate-500 mt-1">Academic Year {academicSession}</p>
                  <div className="mt-5 grid grid-cols-[100px_1fr] gap-5">
                    <div className="h-[100px] w-[100px] rounded-xl border-2 border-white bg-white flex items-center justify-center">
                      <img
                        src={showIdCard.photo || profile.logoUrl}
                        alt={showIdCard.name}
                        className="h-[90px] w-[90px] object-cover rounded-lg"
                      />
                    </div>
                    <div className="text-[11px] text-slate-700 space-y-2">
                      <p><span className="font-semibold">Admission No</span> : {showIdCard.id}</p>
                      <p><span className="font-semibold">Roll No</span> : {showIdCard.id.split('-')[1]}</p>
                      <p><span className="font-semibold">Student Name</span> : {showIdCard.name}</p>
                      <p><span className="font-semibold">Class & Sec</span> : {showIdCard.className}-{showIdCard.section}</p>
                      <p><span className="font-semibold">Date of Birth</span> : {showIdCard.dob}</p>
                      <p><span className="font-semibold">Mobile</span> : {showIdCard.mobile}</p>
                      <p><span className="font-semibold">Address</span> : {showIdCard.address}</p>
                    </div>
                  </div>
                  <div className="mt-8 text-xs text-slate-500 text-center">
                    <div className="border-t border-slate-300 w-40 mx-auto pt-2">Principal Signature</div>
                    <div className="font-semibold">PRINCIPAL</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowIdCard(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
              <button
                onClick={() => downloadIdCardPdf(showIdCard)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Download PDF
              </button>
              <button
                onClick={printIdCard}
                className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
              >
                Print ID Card
              </button>
            </div>
          </div>
        </div>
      )}

      {showIdCardBatch && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-4xl">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-lg font-semibold">Print ID Cards</h3>
                <p className="text-xs text-slate-500">Generate ID cards for a class and print on A4.</p>
              </div>
              <div className="flex gap-2">
                <select
                  value={idCardClass}
                  onChange={(event) => setIdCardClass(event.target.value)}
                  className="border border-slate-200 rounded-lg px-3 py-2 text-xs"
                >
                  {classes.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <button
                  onClick={printIdCardBatch}
                  className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                >
                  Print A4 Sheet
                </button>
              </div>
            </div>
            <div
              ref={idCardBatchRef}
              className="sheet mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {students
                .filter((student) => student.className === idCardClass)
                .map((student) => (
                  <div
                    key={student.id}
                    className="w-[320px] h-[504px] rounded-3xl overflow-hidden border border-slate-200 bg-white"
                  >
                    <div className="relative h-[140px] bg-slate-900 text-white px-6 py-6">
                      <div className="flex items-start gap-4">
                        <div className="h-16 w-16 bg-white rounded-xl overflow-hidden">
                          <img src={profile.logoUrl} alt="logo" className="h-full w-full object-cover" />
                        </div>
                        <div className="flex-1 text-center">
                          <p className="text-sm uppercase tracking-[0.3em] font-semibold">BROTHERHOOD ACADEMY</p>
                          <p className="text-[11px] leading-snug mt-2">
                            {profile.address}
                          </p>
                          <p className="text-[11px] mt-1">Phone: +91 {profile.phone || fallbackPhone}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex h-[364px]">
                      <div className="w-6 bg-gradient-to-b from-slate-900 via-emerald-600 to-yellow-400 text-white">
                        <div className="h-full flex items-end justify-center pb-4">
                          <span className="text-[11px] tracking-widest rotate-180 [writing-mode:vertical-rl]">
                            {academicSession}
                          </span>
                        </div>
                      </div>
                      <div className="flex-1 px-6 py-5">
                        <p className="text-center text-sm font-semibold text-slate-700">STUDENT IDENTITY CARD</p>
                        <p className="text-center text-xs text-slate-500 mt-1">Academic Year {academicSession}</p>
                        <div className="mt-5 grid grid-cols-[100px_1fr] gap-5">
                          <div className="h-[100px] w-[100px] rounded-xl border-2 border-white bg-white flex items-center justify-center">
                            <img
                              src={student.photo || profile.logoUrl}
                              alt={student.name}
                              className="h-[90px] w-[90px] object-cover rounded-lg"
                            />
                          </div>
                          <div className="text-[11px] text-slate-700 space-y-2">
                            <p><span className="font-semibold">Admission No</span> : {student.id}</p>
                            <p><span className="font-semibold">Roll No</span> : {student.id.split('-')[1]}</p>
                            <p><span className="font-semibold">Student Name</span> : {student.name}</p>
                            <p><span className="font-semibold">Class & Sec</span> : {student.className}-{student.section}</p>
                            <p><span className="font-semibold">Date of Birth</span> : {student.dob}</p>
                            <p><span className="font-semibold">Mobile</span> : {student.mobile}</p>
                            <p><span className="font-semibold">Address</span> : {student.address}</p>
                          </div>
                        </div>
                        <div className="mt-8 text-xs text-slate-500 text-center">
                          <div className="border-t border-slate-300 w-40 mx-auto pt-2">Principal Signature</div>
                          <div className="font-semibold">PRINCIPAL</div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowIdCardBatch(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

type StudentModalProps = {
  onClose: () => void
  onSave: (data: any) => void
  initialData?: Student | null
}

const StudentModal = ({ onClose, onSave, initialData }: StudentModalProps) => {
  const [form, setForm] = useState(
    initialData || {
      name: '',
      fatherName: '',
      motherName: '',
      mobile: '',
      address: '',
      dob: '',
      className: classes[0],
      section: sections[0],
      admissionDate: new Date().toISOString().slice(0, 10),
      rte: false,
      photo: '',
    },
  )

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-auto">
        <h3 className="text-lg font-semibold mb-4">{initialData ? 'Edit Student' : 'Add Student'}</h3>
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <label className="flex flex-col gap-2">
            Student Name
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-2">
            Father Name
            <input
              value={form.fatherName}
              onChange={(event) => setForm({ ...form, fatherName: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-2">
            Mother Name
            <input
              value={form.motherName}
              onChange={(event) => setForm({ ...form, motherName: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-2">
            Mobile Number
            <input
              value={form.mobile}
              onChange={(event) => setForm({ ...form, mobile: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-2 md:col-span-2">
            Address
            <input
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-2">
            Date of Birth
            <input
              type="date"
              value={form.dob}
              onChange={(event) => setForm({ ...form, dob: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
            <span className="text-xs text-slate-500">Age: {calculateAge(form.dob)}</span>
          </label>
          <label className="flex flex-col gap-2">
            Admission Date
            <input
              type="date"
              value={form.admissionDate}
              onChange={(event) => setForm({ ...form, admissionDate: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-2">
            Class
            <select
              value={form.className}
              onChange={(event) => setForm({ ...form, className: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            >
              {classes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            Section
            <select
              value={form.section}
              onChange={(event) => setForm({ ...form, section: event.target.value })}
              className="border border-slate-200 rounded-lg px-3 py-2"
            >
              {sections.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            Student Photo
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  if (reader.result) setForm({ ...form, photo: reader.result as string })
                }
                reader.readAsDataURL(file)
              }}
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.rte}
              onChange={(event) => setForm({ ...form, rte: event.target.checked })}
              className="rounded"
            />
            RTE Status
          </label>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2">
          <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold">
            Cancel
          </button>
          <button
            onClick={() => onSave(initialData ? { ...initialData, ...form } : form)}
            className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
          >
            Save Student
          </button>
        </div>
      </div>
    </div>
  )
}

export default App
