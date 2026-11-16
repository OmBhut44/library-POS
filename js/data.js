/**
 * Data Storage Manager for Pixeline Library Management System
 * Handles LocalStorage persistence, calculations, sample data seeding, and backup/restore.
 */

const STORAGE_KEYS = {
  MEMBERS: 'pixeline_members',
  INVOICES: 'pixeline_invoices',
  WAITING_LIST: 'pixeline_waitinglist',
  SETTINGS: 'pixeline_settings',
  EXPENSES: 'pixeline_expenses',
  LOCKERS: 'pixeline_lockers',
  PASSES: 'pixeline_passes',
  PRINT_JOBS: 'pixeline_print_jobs',
  INVOICE_STUDIO_CONFIG: 'pixeline_invoice_studio_config',
  CUSTOM_INVOICE_TEMPLATES: 'pixeline_custom_invoice_templates',
  HALF_A4_PRINT_CONFIG: 'pixeline_half_a4_print_config',
  CASH_AUDITS: 'pixeline_cash_audits',
  INTEGRATIONS_CONFIG: 'pixeline_integrations_config',
  MESSAGE_LOGS: 'pixeline_message_logs'
};

// Default Settings Object
const DEFAULT_SETTINGS = {
  libraryName: 'ULTIMATE SOLUTIONS',
  slogan: 'BUILD • TRANSFORM • GROW',
  address: 'Corporate Heights, Solution Hub',
  phone: '9876543210',
  email: 'contact@ultimatesolutions.in',
  upiId: 'ultimatesolutions@upi',
  merchantName: 'ULTIMATE SOLUTIONS',
  merchantQrImage: null,
  merchantQrType: 'dynamic',
  invoicePrefix: 'US-INV-',
  nextInvoiceSeq: 1001,
  logoBase64: 'assets/img/ultimate-solutions-logo.png',
  iconUrl: 'assets/img/ultimate-solutions-logo.png',
  whatsappTemplate: 'Hello {name}, your Ultimate Solutions subscription ends on {date}. Total dues: ₹{dues}. Kindly renew. Thank you!'
};

/**
 * Calculate member status and days left relative to current date
 */
function getMemberStatusInfo(endingDateStr) {
  if (!endingDateStr) return { status: 'expired', daysLeft: 0 };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const endDate = new Date(endingDateStr);
  endDate.setHours(0, 0, 0, 0);

  const diffTime = endDate - today;
  const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  let status = 'active';
  if (daysLeft < 0) {
    status = 'expired';
  } else if (daysLeft <= 3) {
    status = 'expiring';
  }

  return { status, daysLeft };
}

/**
 * Format date into ISO YYYY-MM-DD
 */
function formatDateISO(dateObj) {
  const d = new Date(dateObj);
  let month = '' + (d.getMonth() + 1);
  let day = '' + d.getDate();
  const year = d.getFullYear();

  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;

  return [year, month, day].join('-');
}

/**
 * Add N days to an ISO date string
 */
function addDaysToDate(isoDateStr, days) {
  const date = new Date(isoDateStr);
  date.setDate(date.getDate() + parseInt(days, 10));
  return formatDateISO(date);
}

// Data Manager Object
const DataManager = {

  // Load Members from Storage
  getMembers() {
    const raw = localStorage.getItem(STORAGE_KEYS.MEMBERS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      console.error("Error parsing members data", e);
      return [];
    }
  },

  // Save Members to Storage
  saveMembers(membersArray) {
    localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(membersArray));
  },

  // Get Member by ID
  getMemberById(id) {
    return this.getMembers().find(m => m.id === id);
  },

  // Get single active Member by Seat No (backwards-compatible)
  getMemberBySeat(seatNo) {
    if (!seatNo) return null;
    return this.getMembers().find(m => (m.seatNo || '').trim().toUpperCase() === seatNo.trim().toUpperCase() && m.status !== 'vacated');
  },

  // Get all active Members occupying a Seat (Multi-Shift slot sharing)
  getMembersBySeat(seatNo) {
    if (!seatNo) return [];
    const upperSeat = seatNo.trim().toUpperCase();
    return this.getMembers().filter(m => (m.seatNo || '').trim().toUpperCase() === upperSeat && m.status !== 'vacated');
  },

  // Check if a specific shift is available on a seat
  isSeatShiftAvailable(seatNo, candidateShift = 'Full Day', excludeMemberId = null) {
    if (!seatNo) return false;
    const occupants = this.getMembersBySeat(seatNo).filter(m => !excludeMemberId || m.id !== excludeMemberId);
    if (occupants.length === 0) return true;

    // If anyone has Full Day, the seat is completely filled
    const hasFullDay = occupants.some(m => {
      const s = (m.shift || 'Full Day').toLowerCase();
      return s.includes('full') || s.includes('24');
    });
    if (hasFullDay) return false;

    // If candidate wants Full Day, seat must have 0 occupants
    const candLower = candidateShift.toLowerCase();
    if (candLower.includes('full') || candLower.includes('24')) return false;

    // Check specific shift conflicts (Morning, Evening, Night)
    const normCand = candLower.includes('morn') ? 'morning'
      : candLower.includes('even') ? 'evening'
      : candLower.includes('night') ? 'night' : 'other';

    return !occupants.some(m => {
      const s = (m.shift || '').toLowerCase();
      if (normCand === 'morning' && s.includes('morn')) return true;
      if (normCand === 'evening' && s.includes('even')) return true;
      if (normCand === 'night' && s.includes('night')) return true;
      return false;
    });
  },

  // Vacate Member and Settle Security Deposit
  vacateMember(id, vacateData = {}) {
    const members = this.getMembers();
    const idx = members.findIndex(m => m.id === id);
    if (idx === -1) return null;

    const member = members[idx];
    member.status = 'vacated';
    member.vacateDate = vacateData.date || formatDateISO(new Date());
    member.depositRefunded = parseFloat(vacateData.refundAmount) || 0;
    member.damageDeduction = parseFloat(vacateData.damageDeduction) || 0;
    member.vacateNotes = vacateData.notes || '';
    member.vacateVoucherNo = 'PRL-CLR-' + String(Date.now()).slice(-4);
    member.updatedAt = new Date().toISOString();

    members[idx] = member;
    this.saveMembers(members);

    // Record clearance refund transaction
    if (member.depositRefunded > 0) {
      this.createInvoice({
        memberId: member.id,
        memberName: member.name,
        memberContact: member.contact,
        seatNo: member.seatNo,
        date: member.vacateDate,
        items: [
          { description: 'Refund Deposit', amount: member.depositRefunded }
        ],
        subtotal: member.depositRefunded,
        discount: 0,
        grandTotal: member.depositRefunded,
        amountPaid: member.depositRefunded,
        balanceDue: 0,
        paymentMode: vacateData.paymentMode || 'Cash',
        notes: `Member vacated seat & deposit settled. Voucher: ${member.vacateVoucherNo}`
      });
    }

    return member;
  },

  // Add or Update Member
  upsertMember(memberData) {
    const members = this.getMembers();
    const existingIndex = members.findIndex(m => m.id === memberData.id);

    // Compute auto fields
    const fees = parseFloat(memberData.fees || 0);
    const feesPaid = parseFloat(memberData.feesPaid || 0);
    memberData.feesLeft = Math.max(0, fees - feesPaid);

    if (existingIndex >= 0) {
      memberData.updatedAt = new Date().toISOString();
      members[existingIndex] = { ...members[existingIndex], ...memberData };
    } else {
      memberData.id = memberData.id || 'mem_' + Date.now();
      memberData.createdAt = new Date().toISOString();
      memberData.updatedAt = new Date().toISOString();
      members.push(memberData);
    }

    this.saveMembers(members);
    return memberData;
  },

  // Delete Member
  deleteMember(id) {
    const members = this.getMembers().filter(m => m.id !== id);
    this.saveMembers(members);
  },

  // Load Invoices
  getInvoices() {
    const raw = localStorage.getItem(STORAGE_KEYS.INVOICES);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  },

  // Save Invoices
  saveInvoices(invoicesArray) {
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoicesArray));
  },

  // Create New Invoice
  createInvoice(invData) {
    const invoices = this.getInvoices();
    const settings = this.getSettings();

    if (!invData.invoiceNo) {
      invData.invoiceNo = settings.invoicePrefix + String(settings.nextInvoiceSeq).padStart(4, '0');
      settings.nextInvoiceSeq = parseInt(settings.nextInvoiceSeq, 10) + 1;
      this.saveSettings(settings);
    }

    invData.id = invData.id || ('inv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));
    invData.createdAt = new Date().toISOString();

    const amtPaid = parseFloat(invData.amountPaid) || 0;
    const isInitiallyVerified = invData.verificationStatus === 'verified' || Boolean(invData.isVerified);
    const initialStatus = isInitiallyVerified ? 'verified' : (amtPaid > 0 ? 'pending_verification' : 'not_applicable');

    invData.verificationStatus = invData.verificationStatus || initialStatus;
    invData.bankUtr = invData.bankUtr || '';

    // Initialize structured payments array for multi-payment tracking & reconciliation
    if (!invData.payments || invData.payments.length === 0) {
      if (amtPaid > 0) {
        invData.payments = [{
          id: 'pay_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
          date: invData.date || new Date().toISOString().split('T')[0],
          amount: amtPaid,
          paymentMode: invData.paymentMode || 'Cash',
          bankUtr: invData.bankUtr || '',
          verificationStatus: initialStatus,
          verifiedAt: isInitiallyVerified ? new Date().toISOString() : null,
          verifiedBy: isInitiallyVerified ? 'Admin' : null,
          notes: invData.notes || 'Initial payment at invoice creation'
        }];
      } else {
        invData.payments = [];
      }
    }

    invoices.unshift(invData);
    this.saveInvoices(invoices);
    return invData;
  },

  // Record an additional or partial payment on an existing invoice / member dues
  recordPayment(invoiceId, paymentData) {
    const invoices = this.getInvoices();
    const inv = invoices.find(i => String(i.id) === String(invoiceId) || String(i.invoiceNo) === String(invoiceId));
    if (!inv) return null;

    const amt = parseFloat(paymentData.amount) || 0;
    if (amt <= 0) return null;

    if (!inv.payments) inv.payments = [];

    const isVerified = Boolean(paymentData.isVerified);
    const status = isVerified ? 'verified' : 'pending_verification';

    const newPayment = {
      id: 'pay_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      date: paymentData.date || new Date().toISOString().split('T')[0],
      amount: amt,
      paymentMode: paymentData.paymentMode || 'UPI',
      bankUtr: paymentData.bankUtr || '',
      verificationStatus: status,
      verifiedAt: isVerified ? new Date().toISOString() : null,
      verifiedBy: isVerified ? 'Admin' : null,
      notes: paymentData.notes || 'Dues payment received'
    };

    inv.payments.push(newPayment);

    // Recompute total amount paid & balance due on invoice
    inv.amountPaid = (parseFloat(inv.amountPaid) || 0) + amt;
    inv.balanceDue = Math.max(0, (parseFloat(inv.grandTotal) || 0) - inv.amountPaid);

    // Update overall invoice verification status:
    const anyPending = inv.payments.some(p => p.verificationStatus === 'pending_verification');
    const allRejected = inv.payments.length > 0 && inv.payments.every(p => p.verificationStatus === 'rejected');
    inv.verificationStatus = anyPending ? 'pending_verification' : (allRejected ? 'rejected' : 'verified');

    this.saveInvoices(invoices);

    // Update linked member's dues
    if (inv.memberId && inv.memberId !== 'GUEST') {
      const member = this.getMemberById(inv.memberId);
      if (member) {
        member.feesPaid = (parseFloat(member.feesPaid) || 0) + amt;
        member.feesLeft = Math.max(0, (parseFloat(member.fees) || 0) - member.feesPaid);
        member.paymentDate = newPayment.date;
        member.paymentMode = newPayment.paymentMode;
        this.upsertMember(member);
      }
    }

    return { invoice: inv, payment: newPayment };
  },

  // Verify a payment with Bank UTR / Cash reconciliation confirmation
  verifyPayment(invoiceId, paymentId, bankUtr = '', notes = '') {
    const invoices = this.getInvoices();
    const inv = invoices.find(i => String(i.id) === String(invoiceId) || String(i.invoiceNo) === String(invoiceId));
    if (!inv) return null;

    if (!inv.payments) return null;
    const payment = inv.payments.find(p => String(p.id) === String(paymentId));
    if (!payment) return null;

    payment.verificationStatus = 'verified';
    payment.verifiedAt = new Date().toISOString();
    payment.verifiedBy = 'Admin';
    if (bankUtr) payment.bankUtr = bankUtr;
    if (notes) payment.notes = (payment.notes ? payment.notes + ' • ' : '') + notes;

    // Check if all payments on invoice are now verified
    const anyPending = inv.payments.some(p => p.verificationStatus === 'pending_verification');
    if (!anyPending) {
      inv.verificationStatus = 'verified';
      inv.verifiedAt = payment.verifiedAt;
      inv.verifiedBy = 'Admin';
    }

    this.saveInvoices(invoices);
    return { invoice: inv, payment };
  },

  // Reject a fraudulent, bounced, or uncredited payment
  rejectPayment(invoiceId, paymentId, reason = '') {
    const invoices = this.getInvoices();
    const inv = invoices.find(i => String(i.id) === String(invoiceId) || String(i.invoiceNo) === String(invoiceId));
    if (!inv) return null;

    if (!inv.payments) return null;
    const payment = inv.payments.find(p => String(p.id) === String(paymentId));
    if (!payment) return null;

    const rejectedAmt = parseFloat(payment.amount) || 0;
    payment.verificationStatus = 'rejected';
    payment.rejectedAt = new Date().toISOString();
    payment.rejectedBy = 'Admin';
    payment.rejectReason = reason || 'Bank credit unverified / payment failed';

    // Reverse amount paid and restore balance due
    inv.amountPaid = Math.max(0, (parseFloat(inv.amountPaid) || 0) - rejectedAmt);
    inv.balanceDue = Math.max(0, (parseFloat(inv.grandTotal) || 0) - inv.amountPaid);

    const anyPending = inv.payments.some(p => p.verificationStatus === 'pending_verification');
    inv.verificationStatus = anyPending ? 'pending_verification' : 'rejected';

    this.saveInvoices(invoices);

    // Roll back member's paid amount and reopen due
    if (inv.memberId && inv.memberId !== 'GUEST') {
      const member = this.getMemberById(inv.memberId);
      if (member) {
        member.feesPaid = Math.max(0, (parseFloat(member.feesPaid) || 0) - rejectedAmt);
        member.feesLeft = Math.max(0, (parseFloat(member.fees) || 0) - member.feesPaid);
        this.upsertMember(member);
      }
    }

    return { invoice: inv, payment };
  },

  // Batch verify all cash payments for end-of-day drawer reconciliation
  verifyAllCashPayments() {
    const invoices = this.getInvoices();
    let count = 0;
    const nowISO = new Date().toISOString();

    invoices.forEach(inv => {
      let modified = false;
      (inv.payments || []).forEach(p => {
        if ((p.paymentMode || '').toLowerCase() === 'cash' && p.verificationStatus === 'pending_verification') {
          p.verificationStatus = 'verified';
          p.verifiedAt = nowISO;
          p.verifiedBy = 'Admin (Cash Drawer)';
          modified = true;
          count++;
        }
      });

      if (modified) {
        const anyPending = (inv.payments || []).some(p => p.verificationStatus === 'pending_verification');
        if (!anyPending) inv.verificationStatus = 'verified';
      }
    });

    if (count > 0) this.saveInvoices(invoices);
    return count;
  },

  // Retrieve list of all unreconciled payments across the entire system
  getUnreconciledPayments() {
    const invoices = this.getInvoices();
    const result = [];

    invoices.forEach(inv => {
      (inv.payments || []).forEach(p => {
        if (p.verificationStatus === 'pending_verification') {
          result.push({
            invoiceId: inv.id,
            invoiceNo: inv.invoiceNumber || inv.invoiceNo,
            invoiceDate: inv.date,
            memberId: inv.memberId,
            memberName: inv.memberName,
            memberContact: inv.memberContact,
            seatNo: inv.seatNo,
            paymentId: p.id,
            paymentDate: p.date,
            amount: p.amount,
            paymentMode: p.paymentMode,
            bankUtr: p.bankUtr,
            notes: p.notes,
            invoiceGrandTotal: inv.grandTotal,
            invoiceBalanceDue: inv.balanceDue
          });
        }
      });
    });

    // Sort newest payments first
    result.sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));
    return result;
  },

  // Generate Complete Member-Wise Accounting Ledger (Chronological Statement)
  getMemberLedger(memberId) {
    const member = this.getMemberById(memberId);
    if (!member) return null;

    const invoices = this.getInvoices().filter(i => String(i.memberId) === String(memberId));
    const entries = [];

    // Check if any invoice already explicitly billed the admission fee
    const alreadyBilledAdmission = invoices.some(inv => 
      inv.items && inv.items.some(it => /admission|registration/i.test(it.description || ''))
    );

    // 1. One-time Admission Fee entry (if not already included in an invoice)
    if (!alreadyBilledAdmission && member.admissionFee && parseFloat(member.admissionFee) > 0) {
      entries.push({
        date: member.joiningDate || (member.createdAt ? member.createdAt.split('T')[0] : '2026-01-01'),
        timestamp: new Date(member.joiningDate || member.createdAt || Date.now()).getTime(),
        refNo: 'REG-' + member.id.slice(-4).toUpperCase(),
        type: 'CHARGE',
        particulars: 'One-Time Library Admission / Registration Fee',
        debit: parseFloat(member.admissionFee),
        credit: 0,
        paymentMode: '-',
        verificationStatus: 'confirmed',
        bankUtr: '-'
      });
    }

    // Baseline fallback if member has no invoices in DB
    if (invoices.length === 0 && member.fees && parseFloat(member.fees) > 0) {
      const joinDate = member.joiningDate || '2026-01-01';
      const joinTime = new Date(joinDate).getTime();
      entries.push({
        date: joinDate,
        timestamp: joinTime,
        refNo: 'MEM-' + member.id.slice(-4).toUpperCase(),
        type: 'CHARGE',
        particulars: `Monthly Seat Subscription (${member.subscriptionDays || 30} days, Seat ${member.seatNo || '-'})`,
        debit: parseFloat(member.fees),
        credit: 0,
        paymentMode: '-',
        verificationStatus: 'billed',
        bankUtr: '-'
      });

      if (member.feesPaid && parseFloat(member.feesPaid) > 0) {
        entries.push({
          date: member.paymentDate || joinDate,
          timestamp: joinTime + 1,
          refNo: 'RCPT-' + member.id.slice(-4).toUpperCase(),
          type: 'PAYMENT',
          particulars: `Payment Received (${member.paymentMode || 'Cash'})`,
          debit: 0,
          credit: parseFloat(member.feesPaid),
          paymentMode: member.paymentMode || 'Cash',
          verificationStatus: 'verified',
          bankUtr: '-'
        });
      }
    }

    // 2. Process all invoices & line items
    invoices.forEach(inv => {
      const invDate = inv.date || (inv.createdAt ? inv.createdAt.split('T')[0] : '2026-01-01');
      const invTime = new Date(invDate).getTime();
      const invRef = inv.invoiceNumber || inv.invoiceNo || inv.id;

      // Line items Debits
      if (inv.items && inv.items.length > 0) {
        inv.items.forEach((it, idx) => {
          entries.push({
            date: invDate,
            timestamp: invTime + idx,
            refNo: invRef,
            type: 'CHARGE',
            particulars: `${it.description || 'Library Services'} (Seat: ${inv.seatNo || member.seatNo || '-'})`,
            debit: parseFloat(it.amount) || 0,
            credit: 0,
            paymentMode: '-',
            verificationStatus: 'billed',
            bankUtr: '-'
          });
        });
      } else {
        // Fallback single debit
        entries.push({
          date: invDate,
          timestamp: invTime,
          refNo: invRef,
          type: 'CHARGE',
          particulars: `Monthly Library Fees (Seat: ${inv.seatNo || member.seatNo || '-'})`,
          debit: parseFloat(inv.grandTotal) || parseFloat(inv.subtotal) || 0,
          credit: 0,
          paymentMode: '-',
          verificationStatus: 'billed',
          bankUtr: '-'
        });
      }

      // Discount Credit (if any)
      if (inv.discount && parseFloat(inv.discount) > 0) {
        entries.push({
          date: invDate,
          timestamp: invTime + 10,
          refNo: invRef,
          type: 'DISCOUNT',
          particulars: 'Discount Allowed / Waiver',
          debit: 0,
          credit: parseFloat(inv.discount),
          paymentMode: 'Adjustment',
          verificationStatus: 'confirmed',
          bankUtr: '-'
        });
      }

      // Payments Credits
      const payments = (inv.payments && inv.payments.length > 0) ? inv.payments : (
        (inv.amountPaid && parseFloat(inv.amountPaid) > 0) ? [{
          id: 'pay_legacy_' + inv.id,
          date: invDate,
          amount: parseFloat(inv.amountPaid),
          paymentMode: inv.paymentMode || 'Cash',
          bankUtr: inv.bankUtr || '',
          verificationStatus: inv.verificationStatus || 'verified',
          notes: 'Invoice payment'
        }] : []
      );

      payments.forEach((p, pIdx) => {
        entries.push({
          date: p.date || invDate,
          timestamp: new Date(p.date || invDate).getTime() + 20 + pIdx,
          refNo: invRef,
          type: 'PAYMENT',
          particulars: `Payment Received (${p.paymentMode || 'Cash'})` + (p.bankUtr ? ` [UTR: ${p.bankUtr}]` : ''),
          debit: 0,
          credit: parseFloat(p.amount) || 0,
          paymentMode: p.paymentMode || 'Cash',
          verificationStatus: p.verificationStatus || 'verified',
          bankUtr: p.bankUtr || '-',
          notes: p.notes || ''
        });
      });
    });

    // 3. Deposit Refund settlement (if member vacated)
    if (member.status === 'vacated' && member.vacateData) {
      const v = member.vacateData;
      if (v.refundAmount && parseFloat(v.refundAmount) > 0) {
        entries.push({
          date: member.vacateDate || new Date().toISOString().split('T')[0],
          timestamp: new Date(member.vacateDate || Date.now()).getTime() + 100,
          refNo: 'REF-' + member.id.slice(-4).toUpperCase(),
          type: 'REFUND',
          particulars: 'Security Deposit Refund Settled on Vacate',
          debit: parseFloat(v.refundAmount),
          credit: 0,
          paymentMode: v.refundMode || 'UPI / Cash',
          verificationStatus: 'confirmed',
          bankUtr: v.refundUtr || '-'
        });
      }
    }

    // Sort chronologically
    entries.sort((a, b) => a.timestamp - b.timestamp);

    // Compute Running Balance
    let runningBalance = 0;
    let totalDebit = 0;
    let totalCredit = 0;
    let totalUnverifiedCredit = 0;

    entries.forEach(entry => {
      totalDebit += entry.debit;
      totalCredit += entry.credit;
      if (entry.verificationStatus === 'pending_verification') {
        totalUnverifiedCredit += entry.credit;
      }
      runningBalance += (entry.debit - entry.credit);
      entry.runningBalance = runningBalance;
    });

    return {
      member,
      summary: {
        totalBilled: totalDebit,
        totalPaidOrCredited: totalCredit,
        totalUnverified: totalUnverifiedCredit,
        netBalanceDue: Math.max(0, runningBalance),
        advanceCredit: Math.max(0, -runningBalance)
      },
      entries
    };
  },

  // Dues Aging Analysis (1-7 days, 8-15 days, 15+ days)
  getDuesAgingSummary() {
    const members = this.getMembers().filter(m => m.status !== 'vacated');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const aging = {
      grace: [], // 1-7 days
      moderate: [], // 8-15 days
      critical: [], // 15+ days
      totalDueAmount: 0
    };

    members.forEach(m => {
      const dues = parseFloat(m.feesLeft) || 0;
      if (dues <= 0) return;

      aging.totalDueAmount += dues;

      // Determine overdue days from paymentDate or joiningDate
      const refDateStr = m.endingDate || m.paymentDate || m.joiningDate;
      const refDate = refDateStr ? new Date(refDateStr) : today;
      refDate.setHours(0, 0, 0, 0);

      const diffDays = Math.max(1, Math.floor((today - refDate) / (1000 * 60 * 60 * 24)));

      const item = {
        member: m,
        dueAmount: dues,
        daysOverdue: diffDays,
        seatNo: m.seatNo,
        contact: m.contact,
        endingDate: m.endingDate
      };

      if (diffDays <= 7) aging.grace.push(item);
      else if (diffDays <= 15) aging.moderate.push(item);
      else aging.critical.push(item);
    });

    return aging;
  },

  // Upcoming Renewals Analysis (Today, 1-3 days, 4-7 days, Expired)
  getUpcomingRenewalsSummary() {
    const members = this.getMembers().filter(m => m.status !== 'vacated');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const renewals = {
      today: [],
      in3Days: [],
      in7Days: [],
      expired: []
    };

    members.forEach(m => {
      if (!m.endingDate) return;
      const endDate = new Date(m.endingDate);
      endDate.setHours(0, 0, 0, 0);

      const diffDays = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));

      const item = {
        member: m,
        daysLeft: diffDays,
        endingDate: m.endingDate,
        dues: parseFloat(m.feesLeft) || 0,
        seatNo: m.seatNo,
        contact: m.contact
      };

      if (diffDays < 0) {
        renewals.expired.push(item);
      } else if (diffDays === 0) {
        renewals.today.push(item);
      } else if (diffDays <= 3) {
        renewals.in3Days.push(item);
      } else if (diffDays <= 7) {
        renewals.in7Days.push(item);
      }
    });

    return renewals;
  },

  // Delete Invoice
  deleteInvoice(id) {
    const invoices = this.getInvoices().filter(i => i.id !== id);
    this.saveInvoices(invoices);
  },

  // 1-Click Member Seat Transfer, Shift Change & Plan Upgrade
  transferAndUpgradeMember(params) {
    const {
      memberId,
      newSeatNo,
      newShift,
      newDays,
      newEndingDate,
      newPlanFee,
      transferFee = 0,
      unusedCredit = 0,
      netPayable = 0,
      amountPaid = 0,
      paymentMode = 'UPI',
      bankUtr = '',
      verificationStatus = 'verified',
      notes = ''
    } = params;

    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');

    const oldSeatNo = member.seatNo;
    const oldShift = member.shift || 'Full Day (24 Hours)';
    const oldEndingDate = member.endingDate;

    // Shift collision check
    if (!this.isSeatShiftAvailable(newSeatNo, newShift, memberId)) {
      throw new Error(`Seat ${newSeatNo} is not available for shift "${newShift}". Collision detected.`);
    }

    // Update member record
    member.seatNo = newSeatNo.toUpperCase();
    member.shift = newShift;
    if (newEndingDate) member.endingDate = newEndingDate;
    if (newDays) member.subscriptionDays = parseInt(newDays, 10);
    member.fees = parseFloat(newPlanFee) || member.fees;
    member.feesPaid = (parseFloat(member.feesPaid) || 0) + parseFloat(amountPaid);

    // Balance due on member
    const balanceDue = Math.max(0, parseFloat(netPayable) - parseFloat(amountPaid));
    member.feesLeft = balanceDue;
    member.paymentDate = formatDateISO(new Date());
    member.paymentMode = paymentMode;

    if (!member.transferHistory) member.transferHistory = [];
    const transferRecord = {
      date: formatDateISO(new Date()),
      timestamp: Date.now(),
      voucherNo: 'PRL-TRF-' + Date.now().toString().slice(-4),
      oldSeatNo,
      newSeatNo: member.seatNo,
      oldShift,
      newShift: member.shift,
      oldEndingDate,
      newEndingDate: member.endingDate,
      unusedCredit: parseFloat(unusedCredit) || 0,
      transferFee: parseFloat(transferFee) || 0,
      newPlanFee: parseFloat(newPlanFee) || 0,
      netPayable: parseFloat(netPayable) || 0,
      amountPaid: parseFloat(amountPaid) || 0,
      balanceDue,
      paymentMode,
      bankUtr,
      notes
    };
    member.transferHistory.push(transferRecord);

    this.upsertMember(member);

    // Create Transfer & Upgrade Invoice
    const items = [];
    items.push({
      description: `Seat Transfer & Plan Upgrade (${oldSeatNo} [${oldShift}] ➔ ${newSeatNo} [${newShift}])`,
      amount: parseFloat(newPlanFee)
    });

    if (parseFloat(transferFee) > 0) {
      items.push({
        description: 'Seat Transfer & Reallocation Admin Fee',
        amount: parseFloat(transferFee)
      });
    }

    const subtotal = (parseFloat(newPlanFee) || 0) + (parseFloat(transferFee) || 0);
    const discount = Math.min(subtotal, parseFloat(unusedCredit) || 0);
    const grandTotal = Math.max(0, subtotal - discount);

    const invoice = this.createInvoice({
      memberId: member.id,
      memberName: member.name,
      memberContact: member.contact,
      seatNo: member.seatNo,
      date: formatDateISO(new Date()),
      items,
      subtotal,
      discount,
      grandTotal,
      amountPaid: parseFloat(amountPaid) || 0,
      balanceDue,
      paymentMode,
      bankUtr,
      verificationStatus,
      notes: notes || `Transfer from ${oldSeatNo} to ${newSeatNo} (${newShift})`
    });

    return { member, invoice, transferRecord };
  },

  // 3-Way Bank & UPI Statement Reconciler Engine
  reconcileBankStatement(statementRows = []) {
    const invoices = this.getInvoices();
    const systemPayments = [];

    invoices.forEach(inv => {
      if (inv.payments && inv.payments.length > 0) {
        inv.payments.forEach(p => {
          systemPayments.push({
            ...p,
            paymentId: p.id || p.paymentId || (inv.id + '-p0'),
            invoiceId: inv.id,
            invoiceNo: inv.invoiceNo,
            memberName: inv.memberName,
            seatNo: inv.seatNo,
            paymentMode: p.paymentMode || inv.paymentMode
          });
        });
      } else if (inv.amountPaid > 0) {
        systemPayments.push({
          paymentId: inv.id + '-p0',
          invoiceId: inv.id,
          invoiceNo: inv.invoiceNo,
          memberName: inv.memberName,
          seatNo: inv.seatNo,
          amount: inv.amountPaid,
          date: inv.date,
          paymentMode: inv.paymentMode,
          bankUtr: inv.bankUtr || '',
          verificationStatus: inv.verificationStatus || 'pending_verification'
        });
      }
    });

    const matched = [];
    const ghostPayments = []; // In system as UPI/Online, but missing in bank feed
    const unclaimedBankCredits = []; // In bank feed, but missing in ERP system
    const amountMismatches = []; // UTR matches but amount differs

    const matchedBankIndices = new Set();
    const matchedSystemIds = new Set();

    // Pass 1: Match by exact 12-digit UTR
    statementRows.forEach((bankRow, bIdx) => {
      const cleanBankUtr = (bankRow.utr || '').replace(/\D/g, '').trim();
      const bankAmt = parseFloat(bankRow.amount) || 0;

      if (cleanBankUtr.length >= 6) {
        const sysMatch = systemPayments.find(sp => {
          if (matchedSystemIds.has(sp.paymentId)) return false;
          const cleanSysUtr = (sp.bankUtr || '').replace(/\D/g, '').trim();
          return cleanSysUtr && (cleanSysUtr === cleanBankUtr || cleanBankUtr.includes(cleanSysUtr) || cleanSysUtr.includes(cleanBankUtr));
        });

        if (sysMatch) {
          matchedBankIndices.add(bIdx);
          matchedSystemIds.add(sysMatch.paymentId);

          const sysAmt = parseFloat(sysMatch.amount) || 0;
          if (Math.abs(sysAmt - bankAmt) < 0.01) {
            matched.push({
              bankRow,
              systemPayment: sysMatch,
              matchType: 'UTR_EXACT'
            });
          } else {
            amountMismatches.push({
              bankRow,
              systemPayment: sysMatch,
              difference: bankAmt - sysAmt,
              matchType: 'UTR_AMOUNT_MISMATCH'
            });
          }
        }
      }
    });

    // Pass 2: Match by exact Date + exact Amount for UPI/Online payments
    statementRows.forEach((bankRow, bIdx) => {
      if (matchedBankIndices.has(bIdx)) return;
      const bankAmt = parseFloat(bankRow.amount) || 0;
      const bankDate = bankRow.date;

      const sysMatch = systemPayments.find(sp => {
        if (matchedSystemIds.has(sp.paymentId)) return false;
        const isOnline = (sp.paymentMode || '').toLowerCase().includes('upi') || (sp.paymentMode || '').toLowerCase().includes('online') || (sp.paymentMode || '').toLowerCase().includes('net');
        if (!isOnline) return false;
        const sysAmt = parseFloat(sp.amount) || 0;
        const dateMatch = !bankDate || !sp.date || bankDate === sp.date;
        return dateMatch && Math.abs(sysAmt - bankAmt) < 0.01;
      });

      if (sysMatch) {
        matchedBankIndices.add(bIdx);
        matchedSystemIds.add(sysMatch.paymentId);
        matched.push({
          bankRow,
          systemPayment: sysMatch,
          matchType: 'DATE_AMOUNT_FUZZY'
        });
      }
    });

    // Flag Unclaimed Bank Credits (in bank feed but not in ERP)
    statementRows.forEach((bankRow, bIdx) => {
      if (!matchedBankIndices.has(bIdx)) {
        unclaimedBankCredits.push(bankRow);
      }
    });

    // Flag Ghost Payments (unverified UPI/Online in ERP that have no corresponding bank entry)
    systemPayments.forEach(sp => {
      const isOnline = (sp.paymentMode || '').toLowerCase().includes('upi') || (sp.paymentMode || '').toLowerCase().includes('online') || (sp.paymentMode || '').toLowerCase().includes('net');
      if (isOnline && sp.verificationStatus === 'pending_verification' && !matchedSystemIds.has(sp.paymentId)) {
        ghostPayments.push(sp);
      }
    });

    return {
      matched,
      ghostPayments,
      unclaimedBankCredits,
      amountMismatches,
      summary: {
        totalBankRows: statementRows.length,
        totalMatched: matched.length,
        totalGhostAlerts: ghostPayments.length,
        totalUnclaimedCredits: unclaimedBankCredits.length,
        totalAmountMismatches: amountMismatches.length
      }
    };
  },

  // Calculate Expected Physical Cash Drawer Balance
  getExpectedCashDrawer(dateStr = null) {
    let totalCashIn = 0;
    let totalCashOut = 0;

    // 1. Cash from invoices and invoice partial payments
    const invoices = this.getInvoices();
    invoices.forEach(inv => {
      if (dateStr && inv.date !== dateStr) return;
      if (inv.payments && inv.payments.length > 0) {
        inv.payments.forEach(p => {
          if ((p.paymentMode || '').toLowerCase() === 'cash' && p.verificationStatus !== 'rejected') {
            totalCashIn += parseFloat(p.amount) || 0;
          }
        });
      } else if ((inv.paymentMode || '').toLowerCase() === 'cash' && inv.amountPaid > 0) {
        totalCashIn += parseFloat(inv.amountPaid) || 0;
      }
    });

    // 2. Cash from Print Counter jobs
    const printJobs = this.getPrintJobs ? this.getPrintJobs() : [];
    printJobs.forEach(pj => {
      if (dateStr && pj.date !== dateStr) return;
      if ((pj.paymentMode || '').toLowerCase() === 'cash' && (pj.paidAmount || pj.amount)) {
        totalCashIn += parseFloat(pj.paidAmount || pj.amount) || 0;
      }
    });

    // 3. Cash from Walk-in Passes
    const passes = this.getPasses ? this.getPasses() : [];
    passes.forEach(pass => {
      if (dateStr && pass.date !== dateStr) return;
      if ((pass.paymentMode || '').toLowerCase() === 'cash' && pass.amount) {
        totalCashIn += parseFloat(pass.amount) || 0;
      }
    });

    // 4. Cash Expenses Paid
    const expenses = this.getExpenses ? this.getExpenses() : [];
    expenses.forEach(exp => {
      if (dateStr && exp.date !== dateStr) return;
      if ((exp.paymentMode || '').toLowerCase() === 'cash') {
        totalCashOut += parseFloat(exp.amount) || 0;
      }
    });

    const netExpected = totalCashIn - totalCashOut;
    return {
      totalCashIn,
      totalCashOut,
      netExpected
    };
  },

  getCashAudits() {
    const raw = localStorage.getItem(STORAGE_KEYS.CASH_AUDITS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  },

  saveCashAudit(auditData) {
    const audits = this.getCashAudits();
    const newAudit = {
      id: 'AUDIT-' + Date.now().toString().slice(-6),
      timestamp: new Date().toISOString(),
      date: auditData.date || formatDateISO(new Date()),
      denominations: auditData.denominations || {},
      physicalCash: parseFloat(auditData.physicalCash) || 0,
      expectedCash: parseFloat(auditData.expectedCash) || 0,
      discrepancy: parseFloat(auditData.discrepancy) || 0,
      cashier: auditData.cashier || 'Admin / Desk Incharge',
      notes: auditData.notes || ''
    };
    audits.unshift(newAudit);
    localStorage.setItem(STORAGE_KEYS.CASH_AUDITS, JSON.stringify(audits));
    return newAudit;
  },

  // Load Waiting List
  getWaitingList() {
    const raw = localStorage.getItem(STORAGE_KEYS.WAITING_LIST);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  },

  // Save Waiting List
  saveWaitingList(list) {
    localStorage.setItem(STORAGE_KEYS.WAITING_LIST, JSON.stringify(list));
  },

  // Upsert Waiting Item
  upsertWaitingItem(item) {
    const list = this.getWaitingList();
    const idx = list.findIndex(w => w.id === item.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...item };
    } else {
      item.id = 'wait_' + Date.now();
      item.dateAdded = item.dateAdded || formatDateISO(new Date());
      list.push(item);
    }
    this.saveWaitingList(list);
    return item;
  },

  // Delete Waiting Item
  deleteWaitingItem(id) {
    const list = this.getWaitingList().filter(w => w.id !== id);
    this.saveWaitingList(list);
  },

  // Load Settings
  getSettings() {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    try {
      const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      if (!parsed.libraryName || parsed.libraryName.includes('Pixeline') || parsed.libraryName.includes('ULTIMATE SOLUTIONS') || parsed.libraryName.includes('Ultimate Solutions')) {
        parsed.libraryName = 'ULTIMATE SOLUTIONS';
      }
      if (!parsed.slogan || parsed.slogan.includes('Read')) {
        parsed.slogan = 'BUILD • TRANSFORM • GROW';
      }
      if (!parsed.logoBase64 || parsed.logoBase64.includes('prime-library')) {
        parsed.logoBase64 = 'assets/img/ultimate-solutions-logo.png';
      }
      if (!parsed.iconUrl || parsed.iconUrl.includes('prime-library')) {
        parsed.iconUrl = 'assets/img/ultimate-solutions-logo.png';
      }
      if (!parsed.merchantName || parsed.merchantName.includes('PRIME') || parsed.merchantName.includes('Prime')) {
        parsed.merchantName = 'ULTIMATE SOLUTIONS';
      }
      return parsed;
    } catch (e) {
      return { ...DEFAULT_SETTINGS };
    }
  },

  // Save Settings
  saveSettings(settingsObj) {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settingsObj));
  },

  // Invoice Studio Config (Field toggles, layout, active template)
  getInvoiceStudioConfig() {
    const raw = localStorage.getItem(STORAGE_KEYS.INVOICE_STUDIO_CONFIG);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  },

  saveInvoiceStudioConfig(config) {
    localStorage.setItem(STORAGE_KEYS.INVOICE_STUDIO_CONFIG, JSON.stringify(config));
  },

  // Custom User-Imported Templates
  getCustomInvoiceTemplates() {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_INVOICE_TEMPLATES);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  },

  saveCustomInvoiceTemplates(templates) {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_INVOICE_TEMPLATES, JSON.stringify(templates));
  },

  // Half-A4 Invoice Print Config (Header toggle, Top/Bottom A4 position, margins)
  getHalfA4PrintConfig() {
    const raw = localStorage.getItem(STORAGE_KEYS.HALF_A4_PRINT_CONFIG);
    if (!raw) {
      return {
        showHeader: false, // Initially false / hidden as requested by user
        position: 'top', // 'top' (1st print), 'bottom' (2nd print on same A4), 'cut-a5' (pre-cut half sheet), 'dual' (both halves)
        marginTop: 6, // mm
        marginLeft: 8, // mm
        marginRight: 8, // mm
        marginBottom: 6, // mm
        scale: 100, // percentage
        showSignatures: true,
        showPaymentBadge: true
      };
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      return {
        showHeader: false,
        position: 'top',
        marginTop: 6,
        marginLeft: 8,
        marginRight: 8,
        marginBottom: 6,
        scale: 100,
        showSignatures: true,
        showPaymentBadge: true
      };
    }
  },

  saveHalfA4PrintConfig(config) {
    localStorage.setItem(STORAGE_KEYS.HALF_A4_PRINT_CONFIG, JSON.stringify(config));
  },

  // Integrations Configuration (WhatsApp, Email SMTP, Bulk SMS)
  getIntegrationsConfig() {
    const raw = localStorage.getItem(STORAGE_KEYS.INTEGRATIONS_CONFIG);
    if (!raw) {
      return {
        whatsapp: {
          sendMode: 'web', // 'web' (WhatsApp Web / App protocol) or 'cloud_api'
          countryCode: '91',
          autoDelaySeconds: 2,
          templates: {
            duesReminder: `*ULTIMATE SOLUTIONS - PAYMENT REMINDER*
---------------------------------------
Dear *{student_name}* (Seat: *{seat_no}*, Shift: *{shift}*),
Your library fee balance of *₹{due_amount}* is pending.
📅 Due Date: {expiry_date}
💳 UPI Payment ID: *{upi_id}*
Kindly clear your dues at the earliest. Thank you!
---------------------------------------
_{library_name}_`,
            expiryAlert: `*ULTIMATE SOLUTIONS - MEMBERSHIP EXPIRY NOTICE*
---------------------------------------
Hello *{student_name}*,
Your study library seat (*{seat_no}*) subscription is expiring in *{days_left} day(s)* on *{expiry_date}*.
To avoid seat release to waitlist, please renew your slot in advance.
Monthly Fee: *₹{plan_fee}*
Instant Pay: *{upi_id}*
---------------------------------------
_{library_name}_`,
            welcomeNotice: `*WELCOME TO ULTIMATE SOLUTIONS!* 📚
---------------------------------------
Dear *{student_name}*,
Your seat admission has been confirmed!
💺 Seat: *{seat_no}* | Shift: *{shift}*
📅 Valid: {joining_date} to {expiry_date}
We wish you absolute focus and success in your exams!
---------------------------------------
_{library_name}_`,
            transferVoucher: `*ULTIMATE SOLUTIONS - SEAT TRANSFER CONFIRMATION*
---------------------------------------
Dear *{student_name}*,
Your seat transfer has been executed successfully!
🔀 New Seat: *{seat_no}* | Shift: *{shift}*
💵 Pro-Rata Fee Settled: ₹{amount_paid}
📅 New Expiry: {expiry_date}
---------------------------------------
_{library_name}_`
          }
        },
        smtp: {
          enabled: false,
          host: 'smtp.gmail.com',
          port: 587,
          secure: false,
          username: '',
          password: '',
          fromEmail: 'desk@primelibrary.in',
          fromName: 'Ultimate Solutions Admin',
          replyTo: 'desk@primelibrary.in'
        },
        sms: {
          enabled: false,
          provider: 'fast2sms', // 'fast2sms', 'msg91', 'twilio'
          apiKey: '',
          senderId: 'PRMLIB',
          route: 'q',
          defaultMessage: 'Dear {student_name}, your library seat {seat_no} fee of Rs.{due_amount} is pending. Please clear by {expiry_date}. - Prime Library'
        }
      };
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      return {};
    }
  },

  saveIntegrationsConfig(cfg) {
    localStorage.setItem(STORAGE_KEYS.INTEGRATIONS_CONFIG, JSON.stringify(cfg));
  },

  // Message Logs (Audit trail for WhatsApp, Email, SMS campaigns)
  getMessageLogs() {
    const raw = localStorage.getItem(STORAGE_KEYS.MESSAGE_LOGS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  },

  saveMessageLogs(logs) {
    localStorage.setItem(STORAGE_KEYS.MESSAGE_LOGS, JSON.stringify(logs));
  },

  logMessage(logData) {
    const logs = this.getMessageLogs();
    const newLog = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      channel: logData.channel || 'whatsapp', // 'whatsapp', 'email', 'sms'
      recipientName: logData.recipientName || 'Member',
      recipientContact: logData.recipientContact || '-',
      messageType: logData.messageType || 'Custom Alert',
      summary: logData.summary || '',
      status: logData.status || 'sent', // 'sent', 'queued', 'failed'
      timestamp: new Date().toISOString()
    };
    logs.unshift(newLog);
    if (logs.length > 250) logs.pop(); // keep last 250 logs
    this.saveMessageLogs(logs);
    return newLog;
  },

  // Export full app database to JSON string
  exportFullBackupJSON() {
    const data = {
      version: '1.3',
      exportedAt: new Date().toISOString(),
      members: this.getMembers(),
      invoices: this.getInvoices(),
      waitingList: this.getWaitingList(),
      expenses: this.getExpenses(),
      lockers: this.getLockers(),
      passes: this.getPasses(),
      printJobs: this.getPrintJobs(),
      invoiceStudioConfig: this.getInvoiceStudioConfig(),
      customInvoiceTemplates: this.getCustomInvoiceTemplates(),
      halfA4PrintConfig: this.getHalfA4PrintConfig(),
      settings: this.getSettings()
    };
    return JSON.stringify(data, null, 2);
  },

  // Restore full app database from JSON string
  restoreFullBackupJSON(jsonStr) {
    const data = JSON.parse(jsonStr);
    if (data.members) this.saveMembers(data.members);
    if (data.invoices) this.saveInvoices(data.invoices);
    if (data.waitingList) this.saveWaitingList(data.waitingList);
    if (data.expenses) this.saveExpenses(data.expenses);
    if (data.lockers) this.saveLockers(data.lockers);
    if (data.passes) this.savePasses(data.passes);
    if (data.printJobs) this.savePrintJobs(data.printJobs);
    if (data.invoiceStudioConfig) this.saveInvoiceStudioConfig(data.invoiceStudioConfig);
    if (data.customInvoiceTemplates) this.saveCustomInvoiceTemplates(data.customInvoiceTemplates);
    if (data.halfA4PrintConfig) this.saveHalfA4PrintConfig(data.halfA4PrintConfig);
    if (data.settings) this.saveSettings(data.settings);
    return true;
  },

  // Load Expenses
  getExpenses() {
    const raw = localStorage.getItem(STORAGE_KEYS.EXPENSES);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  },

  // Save Expenses
  saveExpenses(expensesArray) {
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expensesArray));
  },

  // Create New Expense
  createExpense(expData) {
    const expenses = this.getExpenses();
    expData.id = expData.id || 'exp_' + Date.now();
    expData.createdAt = new Date().toISOString();
    expenses.unshift(expData);
    this.saveExpenses(expenses);
    return expData;
  },

  // Delete Expense
  deleteExpense(id) {
    const expenses = this.getExpenses().filter(e => e.id !== id);
    this.saveExpenses(expenses);
  },

  // ==========================================
  // LOCKER RENTAL MANAGEMENT & COMBOS
  // ==========================================
  getLockers() {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCKERS);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.error("Error parsing lockers data", e);
      }
    }
    // Default 50 Lockers L-01 to L-50
    const defaultLockers = [];
    for (let i = 1; i <= 50; i++) {
      const numStr = String(i).padStart(2, '0');
      defaultLockers.push({
        lockerNo: `L-${numStr}`,
        status: 'vacant', // 'vacant' | 'occupied' | 'expiring' | 'expired'
        memberId: null,
        memberName: '',
        memberContact: '',
        assignedSeat: '',
        monthlyFee: 300,
        startDate: '',
        endDate: '',
        depositHeld: 200,
        notes: ''
      });
    }
    // Pre-allocate a few lockers to sample members for immediate realism
    const members = this.getMembers();
    if (members.length >= 3) {
      const todayStr = formatDateISO(new Date());
      defaultLockers[0].status = 'occupied';
      defaultLockers[0].memberId = members[0].id;
      defaultLockers[0].memberName = members[0].name;
      defaultLockers[0].memberContact = members[0].contact;
      defaultLockers[0].assignedSeat = members[0].seatNo;
      defaultLockers[0].startDate = addDaysToDate(todayStr, -20);
      defaultLockers[0].endDate = addDaysToDate(todayStr, 10);
      defaultLockers[0].notes = 'Locker Key #101 issued';

      defaultLockers[1].status = 'occupied';
      defaultLockers[1].memberId = members[1].id;
      defaultLockers[1].memberName = members[1].name;
      defaultLockers[1].memberContact = members[1].contact;
      defaultLockers[1].assignedSeat = members[1].seatNo;
      defaultLockers[1].startDate = addDaysToDate(todayStr, -28);
      defaultLockers[1].endDate = addDaysToDate(todayStr, 2); // expiring
      defaultLockers[1].notes = 'Locker Key #102 issued';

      if (members[2]) {
        defaultLockers[2].status = 'occupied';
        defaultLockers[2].memberId = members[2].id;
        defaultLockers[2].memberName = members[2].name;
        defaultLockers[2].memberContact = members[2].contact;
        defaultLockers[2].assignedSeat = members[2].seatNo;
        defaultLockers[2].startDate = addDaysToDate(todayStr, -35);
        defaultLockers[2].endDate = addDaysToDate(todayStr, -5); // expired
        defaultLockers[2].notes = 'Key #103. Reminder sent';
      }
    }
    this.saveLockers(defaultLockers);
    return defaultLockers;
  },

  saveLockers(lockersList) {
    localStorage.setItem(STORAGE_KEYS.LOCKERS, JSON.stringify(lockersList));
  },

  allocateLocker(lockerNo, allocData) {
    const lockers = this.getLockers();
    const idx = lockers.findIndex(l => l.lockerNo === lockerNo);
    if (idx === -1) return null;

    lockers[idx] = {
      ...lockers[idx],
      status: 'occupied',
      memberId: allocData.memberId || null,
      memberName: allocData.memberName || '',
      memberContact: allocData.memberContact || '',
      assignedSeat: allocData.assignedSeat || '',
      monthlyFee: parseFloat(allocData.monthlyFee) || 300,
      depositHeld: parseFloat(allocData.depositHeld) || 200,
      startDate: allocData.startDate || formatDateISO(new Date()),
      endDate: allocData.endDate || addDaysToDate(formatDateISO(new Date()), 30),
      notes: allocData.notes || 'Key issued'
    };

    this.saveLockers(lockers);

    // Record invoice transaction for locker rental + deposit
    const fee = parseFloat(allocData.monthlyFee) || 300;
    const deposit = parseFloat(allocData.depositHeld) || 0;
    const total = fee + deposit;

    if (total > 0) {
      this.createInvoice({
        memberId: allocData.memberId || undefined,
        memberName: allocData.memberName || `Locker ${lockerNo} User`,
        memberContact: allocData.memberContact || '',
        seatNo: allocData.assignedSeat || lockerNo,
        date: allocData.startDate || formatDateISO(new Date()),
        items: [
          { description: `Locker Rental (${lockerNo})`, amount: fee },
          ...(deposit > 0 ? [{ description: `Locker Key Deposit (${lockerNo})`, amount: deposit }] : [])
        ],
        subtotal: total,
        discount: 0,
        grandTotal: total,
        amountPaid: total,
        balanceDue: 0,
        paymentMode: allocData.paymentMode || 'Cash',
        notes: `Allocated Locker ${lockerNo} till ${lockers[idx].endDate}`
      });
    }

    return lockers[idx];
  },

  vacateLocker(lockerNo, refundData = {}) {
    const lockers = this.getLockers();
    const idx = lockers.findIndex(l => l.lockerNo === lockerNo);
    if (idx === -1) return null;

    const currentLocker = lockers[idx];
    const prevDeposit = currentLocker.depositHeld || 0;

    lockers[idx] = {
      ...lockers[idx],
      status: 'vacant',
      memberId: null,
      memberName: '',
      memberContact: '',
      assignedSeat: '',
      startDate: '',
      endDate: '',
      depositHeld: 200,
      notes: ''
    };

    this.saveLockers(lockers);

    // Record refund transaction if deposit refunded
    if (refundData.refundDeposit && prevDeposit > 0) {
      this.createInvoice({
        memberName: currentLocker.memberName || `Locker ${lockerNo}`,
        memberContact: currentLocker.memberContact || '',
        seatNo: lockerNo,
        date: formatDateISO(new Date()),
        items: [
          { description: `Locker Key Deposit Refund (${lockerNo})`, amount: prevDeposit }
        ],
        subtotal: prevDeposit,
        discount: 0,
        grandTotal: prevDeposit,
        amountPaid: prevDeposit,
        balanceDue: 0,
        paymentMode: refundData.paymentMode || 'Cash',
        notes: `Locker ${lockerNo} surrendered & key returned`
      });
    }

    return lockers[idx];
  },

  renewLocker(lockerNo, days = 30, fee = 300, paymentMode = 'Cash') {
    const lockers = this.getLockers();
    const idx = lockers.findIndex(l => l.lockerNo === lockerNo);
    if (idx === -1) return null;

    const todayStr = formatDateISO(new Date());
    let baseDate = todayStr;
    if (lockers[idx].endDate && new Date(lockers[idx].endDate) > new Date(todayStr)) {
      baseDate = lockers[idx].endDate;
    }

    lockers[idx].endDate = addDaysToDate(baseDate, days);
    lockers[idx].status = 'occupied';
    this.saveLockers(lockers);

    // Record invoice transaction
    this.createInvoice({
      memberId: lockers[idx].memberId || undefined,
      memberName: lockers[idx].memberName || `Locker ${lockerNo}`,
      memberContact: lockers[idx].memberContact || '',
      seatNo: lockers[idx].assignedSeat || lockerNo,
      date: todayStr,
      items: [
        { description: `Locker Renewal (${lockerNo}) +${days}d`, amount: fee }
      ],
      subtotal: fee,
      discount: 0,
      grandTotal: fee,
      amountPaid: fee,
      balanceDue: 0,
      paymentMode: paymentMode,
      notes: `Renewed Locker ${lockerNo} till ${lockers[idx].endDate}`
    });

    return lockers[idx];
  },

  // ==========================================
  // HOURLY & DAILY WALK-IN PASSES
  // ==========================================
  getPasses() {
    const raw = localStorage.getItem(STORAGE_KEYS.PASSES);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.error("Error parsing passes", e);
      }
    }
    // Seed initial realistic passes
    const todayStr = formatDateISO(new Date());
    const initialPasses = [
      {
        id: 'pass_1001',
        passNo: 'PRL-PASS-1001',
        passType: '1-Day Pass',
        visitorName: 'Harsh Vardhan',
        contact: '9825143210',
        allocatedSeat: 'B-Rot-12',
        issuedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
        validUntil: new Date(Date.now() + 9 * 3600 * 1000).toISOString(),
        durationText: '1 Full Day',
        amountPaid: 120,
        paymentMode: 'UPI / QR',
        status: 'active',
        notes: 'GPSC Mains Study'
      },
      {
        id: 'pass_1002',
        passNo: 'PRL-PASS-1002',
        passType: 'Hourly Token',
        visitorName: 'Priya Joshi',
        contact: '9428512345',
        allocatedSeat: 'G-Rot-05',
        issuedAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
        validUntil: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
        durationText: '4 Hours',
        amountPaid: 90,
        paymentMode: 'Cash',
        status: 'active',
        notes: 'College Exam Prep'
      }
    ];
    this.savePasses(initialPasses);
    return initialPasses;
  },

  savePasses(passesList) {
    localStorage.setItem(STORAGE_KEYS.PASSES, JSON.stringify(passesList));
  },

  createPass(passData) {
    const passes = this.getPasses();
    const settings = this.getSettings();

    passData.id = passData.id || 'pass_' + Date.now();
    passData.passNo = passData.passNo || ('PRL-PASS-' + String(Date.now()).slice(-4));
    passData.issuedAt = passData.issuedAt || new Date().toISOString();
    passData.status = 'active';

    passes.unshift(passData);
    this.savePasses(passes);

    // Record invoice transaction for revenue tracking
    const amt = parseFloat(passData.amountPaid) || 0;
    if (amt > 0) {
      this.createInvoice({
        memberName: passData.visitorName,
        memberContact: passData.contact,
        seatNo: passData.allocatedSeat,
        date: formatDateISO(new Date()),
        items: [
          { description: `Walk-In Pass: ${passData.passType} (${passData.durationText})`, amount: amt }
        ],
        subtotal: amt,
        discount: 0,
        grandTotal: amt,
        amountPaid: amt,
        balanceDue: 0,
        paymentMode: passData.paymentMode || 'Cash',
        notes: `Pass ${passData.passNo} on Seat ${passData.allocatedSeat}`
      });
    }

    return passData;
  },

  completePass(id) {
    const passes = this.getPasses();
    const idx = passes.findIndex(p => p.id === id);
    if (idx !== -1) {
      passes[idx].status = 'completed';
      passes[idx].completedAt = new Date().toISOString();
      this.savePasses(passes);
    }
  },

  // ==========================================
  // IN-HOUSE PRINTING, XEROX & SCANNING BILLING
  // ==========================================
  getPrintJobs() {
    const raw = localStorage.getItem(STORAGE_KEYS.PRINT_JOBS);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.error("Error parsing print jobs", e);
      }
    }
    const todayStr = formatDateISO(new Date());
    const initialJobs = [
      {
        id: 'prt_1001',
        receiptNo: 'PRL-PRT-1001',
        date: todayStr,
        customerType: 'member',
        customerName: 'Gold Dipakben',
        seatNo: 'G-A2',
        contact: '9157138271',
        items: [
          { type: 'B&W Print / Xerox', pages: 35, rate: 2, total: 70 },
          { type: 'Color Print', pages: 4, rate: 10, total: 40 },
          { type: 'Spiral Binding', qty: 1, rate: 30, total: 30 }
        ],
        subtotal: 140,
        discount: 0,
        grandTotal: 140,
        paymentMode: 'UPI / QR',
        status: 'paid',
        notes: 'GPSC Mock Test 1 Booklet'
      }
    ];
    this.savePrintJobs(initialJobs);
    return initialJobs;
  },

  savePrintJobs(jobsList) {
    localStorage.setItem(STORAGE_KEYS.PRINT_JOBS, JSON.stringify(jobsList));
  },

  createPrintJob(jobData) {
    const jobs = this.getPrintJobs();
    jobData.id = jobData.id || 'prt_' + Date.now();
    jobData.receiptNo = jobData.receiptNo || ('PRL-PRT-' + String(Date.now()).slice(-4));
    jobData.date = jobData.date || formatDateISO(new Date());

    jobs.unshift(jobData);
    this.savePrintJobs(jobs);

    const amt = parseFloat(jobData.grandTotal) || 0;

    // If customer selected "Add to Member Dues", add to member feesLeft
    if (jobData.paymentMode === 'Add to Member Dues' && jobData.memberId) {
      const members = this.getMembers();
      const mIdx = members.findIndex(m => m.id === jobData.memberId);
      if (mIdx !== -1) {
        members[mIdx].fees = (parseFloat(members[mIdx].fees) || 0) + amt;
        members[mIdx].feesLeft = (parseFloat(members[mIdx].feesLeft) || 0) + amt;
        this.saveMembers(members);
      }
    } else if (amt > 0) {
      // Record in Invoices as immediate collected revenue
      this.createInvoice({
        memberId: jobData.memberId || undefined,
        memberName: jobData.customerName,
        memberContact: jobData.contact,
        seatNo: jobData.seatNo || 'Counter',
        date: jobData.date,
        items: jobData.items.map(it => ({
          description: `${it.type} (${it.pages || it.qty || 1} units)`,
          amount: it.total
        })),
        subtotal: jobData.subtotal,
        discount: jobData.discount || 0,
        grandTotal: amt,
        amountPaid: amt,
        balanceDue: 0,
        paymentMode: jobData.paymentMode || 'Cash',
        notes: `Print Job ${jobData.receiptNo}: ${jobData.notes || ''}`
      });
    }

    return jobData;
  },

  deletePrintJob(id) {
    const jobs = this.getPrintJobs().filter(j => j.id !== id);
    this.savePrintJobs(jobs);
  },

  // Clear all default/existing members, invoices, expenses, lockers, passes, and waiting list data
  clearAllData() {
    this.saveMembers([]);
    this.saveInvoices([]);
    this.saveWaitingList([]);
    this.saveExpenses([]);
    this.saveLockers([]);
    this.savePasses([]);
    this.savePrintJobs([]);
  },

  // Seed Realistic Sample Data based on PDF Register
  seedSampleData(force = false) {
    if (!force && localStorage.getItem(STORAGE_KEYS.MEMBERS)) {
      return; // Already initialized
    }

    const todayStr = formatDateISO(new Date());

    // Sample Members based on Girls & Boys sections (Image 1)
    const sampleMembers = [
      {
        id: 'mem_1',
        seatNo: 'G-A2',
        name: 'Gold Dipakben',
        contact: '9157138271',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -25),
        endingDate: addDaysToDate(todayStr, 5),
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -25),
        paymentMode: 'Cash / Online',
        otherInfo: 'savarello02-urvashi12'
      },
      {
        id: 'mem_2',
        seatNo: 'B-A3',
        name: 'Parmar Jitu',
        contact: '9512439513',
        shift: 'Morning',
        joiningDate: addDaysToDate(todayStr, -10),
        endingDate: addDaysToDate(todayStr, 20),
        subscriptionDays: 30,
        fees: 900,
        feesPaid: 900,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -10),
        paymentMode: 'Cash',
        otherInfo: ''
      },
      {
        id: 'mem_3',
        seatNo: 'G-A5',
        name: 'Parmar Divyaben',
        contact: '9574854507',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -24),
        endingDate: addDaysToDate(todayStr, 6),
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -24),
        paymentMode: 'Cash / Online',
        otherInfo: ''
      },
      {
        id: 'mem_4',
        seatNo: 'G-B1',
        name: 'Parmar Nishaben',
        contact: '9687781750',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -33),
        endingDate: addDaysToDate(todayStr, -3),
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -33),
        paymentMode: 'Cash / Online',
        otherInfo: 'kale feesh'
      },
      {
        id: 'mem_5',
        seatNo: 'B-A7',
        name: 'Solanki Mahesh',
        contact: '9427793393',
        shift: 'Afternoon',
        joiningDate: addDaysToDate(todayStr, -23),
        endingDate: addDaysToDate(todayStr, 7),
        subscriptionDays: 30,
        fees: 1100,
        feesPaid: 1100,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -23),
        paymentMode: 'Cash / Online',
        otherInfo: ''
      },
      {
        id: 'mem_6',
        seatNo: 'G-B4',
        name: 'Gohel Jayshreeben',
        contact: '9033295971',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -28),
        endingDate: addDaysToDate(todayStr, 2), // Expiring in 2 days!
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -28),
        paymentMode: 'Cash / Online',
        otherInfo: ''
      },
      {
        id: 'mem_7',
        seatNo: 'B-B1',
        name: 'Chirag Agrawat',
        contact: '7600737047',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -8),
        endingDate: addDaysToDate(todayStr, 22),
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -8),
        paymentMode: 'Cash / Online',
        otherInfo: ''
      },
      {
        id: 'mem_8',
        seatNo: 'B-B3',
        name: 'Hitesh Ladumor',
        contact: '8469855347',
        shift: 'Night',
        joiningDate: addDaysToDate(todayStr, -4),
        endingDate: addDaysToDate(todayStr, 5),
        subscriptionDays: 9,
        fees: 500,
        feesPaid: 0, // Dues left!
        feesLeft: 500,
        depositHeld: 300,
        paymentDate: '',
        paymentMode: 'Cash',
        otherInfo: 'kale feesh'
      },
      {
        id: 'mem_9',
        seatNo: 'B-C2',
        name: 'Chudasma Manraj-sinh',
        contact: '6351183963',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -14),
        endingDate: addDaysToDate(todayStr, 16),
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -14),
        paymentMode: 'Cash / Online',
        otherInfo: ''
      },
      {
        id: 'mem_10',
        seatNo: 'B-C26',
        name: 'Khavdiya Tirthbhai',
        contact: '9723549270',
        shift: 'Evening',
        joiningDate: addDaysToDate(todayStr, -60),
        endingDate: addDaysToDate(todayStr, 124),
        subscriptionDays: 184,
        fees: 6600,
        feesPaid: 6600,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -60),
        paymentMode: 'Cash / Online',
        otherInfo: 'sanje 9 to 12'
      },
      {
        id: 'mem_11',
        seatNo: 'B-D1',
        name: 'Sarvaiya Vishvraj',
        contact: '9924771949',
        shift: 'Full-day',
        joiningDate: addDaysToDate(todayStr, -19),
        endingDate: addDaysToDate(todayStr, 11),
        subscriptionDays: 30,
        fees: 1200,
        feesPaid: 1200,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -19),
        paymentMode: 'Cash / Online',
        otherInfo: ''
      },
      {
        id: 'mem_12',
        seatNo: 'G-Rot-1',
        name: 'Joshi Ravi',
        contact: '9727913844',
        shift: 'Morning',
        joiningDate: addDaysToDate(todayStr, -15),
        endingDate: addDaysToDate(todayStr, 14),
        subscriptionDays: 29,
        fees: 750,
        feesPaid: 750,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -15),
        paymentMode: 'Cash / Online',
        otherInfo: '7 to 12 rotation'
      },
      {
        id: 'mem_13',
        seatNo: 'B-Rot-1',
        name: 'Maru Hiran',
        contact: '6953713030',
        shift: 'Night',
        joiningDate: addDaysToDate(todayStr, -3),
        endingDate: addDaysToDate(todayStr, 26),
        subscriptionDays: 29,
        fees: 700,
        feesPaid: 700,
        feesLeft: 0,
        depositHeld: 300,
        paymentDate: addDaysToDate(todayStr, -3),
        paymentMode: 'Cash',
        otherInfo: '8 to 11 sanje'
      }
    ];

    this.saveMembers(sampleMembers);

    // Initial Invoices as per Image 2
    const sampleInvoices = [
      {
        id: 'inv_1001',
        invoiceNo: 'PRL-INV-1001',
        memberId: 'mem_3',
        memberName: 'Parmar Divyaben',
        memberContact: '9574854507',
        seatNo: 'G-A5',
        date: todayStr,
        periodFrom: addDaysToDate(todayStr, -24),
        periodTo: addDaysToDate(todayStr, 6),
        items: [
          { description: 'Fees', qty: 1, amount: 1200 },
          { description: 'Security Deposit', qty: 1, amount: 300 }
        ],
        subtotal: 1500,
        discount: 0,
        grandTotal: 1500,
        amountPaid: 1500,
        balanceDue: 0,
        paymentMode: 'Cash / Online',
        notes: 'Monthly fee + deposit payment received'
      },
      {
        id: 'inv_1002',
        invoiceNo: 'PRL-INV-1002',
        memberId: 'mem_9',
        memberName: 'Chudasma Manraj-sinh',
        memberContact: '6351183963',
        seatNo: 'B-C2',
        date: addDaysToDate(todayStr, -14),
        periodFrom: addDaysToDate(todayStr, -14),
        periodTo: addDaysToDate(todayStr, 16),
        items: [
          { description: 'Fees', qty: 1, amount: 1200 },
          { description: 'Security Deposit', qty: 1, amount: 300 }
        ],
        subtotal: 1500,
        discount: 0,
        grandTotal: 1500,
        amountPaid: 1500,
        balanceDue: 0,
        paymentMode: 'Cash / Online',
        notes: 'Full payment received'
      }
    ];

    this.saveInvoices(sampleInvoices);

    // Initial Waiting List
    const sampleWaiting = [
      {
        id: 'wait_1',
        name: 'Ketan Bhati',
        contact: '9898123456',
        preferredShift: 'Morning 7 AM to 1 PM (Zone A)',
        dateAdded: addDaysToDate(todayStr, -5),
        notes: 'Needs quiet corner seat'
      },
      {
        id: 'wait_2',
        name: 'Sneha Patel',
        contact: '9724112233',
        preferredShift: 'Night Shift 7 PM to 12 AM',
        dateAdded: addDaysToDate(todayStr, -2),
        notes: 'Prefers Zone B near Wi-Fi router'
      }
    ];

    this.saveWaitingList(sampleWaiting);

    // Initial Sample Expenses (Operating costs for P&L)
    const sampleExpenses = [
      {
        id: 'exp_1',
        title: 'Torrent Power Electricity & AC Bill',
        category: 'Electricity & AC',
        amount: 8450,
        date: addDaysToDate(todayStr, -12),
        paymentMode: 'Online',
        notes: 'Monthly power consumption'
      },
      {
        id: 'exp_2',
        title: 'ACT Fibernet Commercial Fiber Wi-Fi',
        category: 'Wi-Fi / Internet',
        amount: 1499,
        date: addDaysToDate(todayStr, -7),
        paymentMode: 'Online',
        notes: '300 Mbps unlimited plan'
      },
      {
        id: 'exp_3',
        title: 'Daily Newspapers & Competitive Magazines',
        category: 'Newspaper & Magazines',
        amount: 720,
        date: addDaysToDate(todayStr, -4),
        paymentMode: 'Cash',
        notes: 'The Hindu, Indian Express, Divya Bhaskar'
      },
      {
        id: 'exp_4',
        title: 'Housekeeping & Sanitization Supplies',
        category: 'Cleaning & Housekeeping',
        amount: 1250,
        date: addDaysToDate(todayStr, -2),
        paymentMode: 'Cash',
        notes: 'Phenyl, hand wash, dusters, tissue boxes'
      },
      {
        id: 'exp_5',
        title: 'Library Assistant Supervisor Stipend',
        category: 'Staff Salary',
        amount: 12000,
        date: addDaysToDate(todayStr, -20),
        paymentMode: 'Online',
        notes: 'Monthly staff remuneration'
      }
    ];
    this.saveExpenses(sampleExpenses);

    this.saveSettings(DEFAULT_SETTINGS);
  }
};

window.DataManager = DataManager;

