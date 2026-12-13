// HR document types of an employee's attachments, and the folder each one goes to in the HR SharePoint library
// (modules/m365business.js). One list for the server; the browser has the same keys with its labels (public/ops.js).
'use strict';
const HR_FOLDERS = ['01 Identity', '02 Contracts', '03 Medical & Insurance', '04 Leave', '05 Payroll', '06 Letters', '07 Disciplinary', '08 Training & HSE', '09 Offboarding', '99 Other'];
// key → [folder, label used in the file name]
const HR_DOC_TYPES = {
  passport: ['01 Identity', 'Passport'], residence_visa: ['01 Identity', 'Residence Visa'], emirates_id: ['01 Identity', 'Emirates ID'],
  labour_card: ['01 Identity', 'Labour Card'], photo: ['01 Identity', 'Photo'],
  offer_letter: ['02 Contracts', 'Offer Letter'], mohre_contract: ['02 Contracts', 'MOHRE Contract'], internal_contract: ['02 Contracts', 'Internal Contract'], contract_addendum: ['02 Contracts', 'Contract Addendum'],
  medical: ['03 Medical & Insurance', 'Medical'], insurance: ['03 Medical & Insurance', 'Insurance'],
  leave: ['04 Leave', 'Leave'],
  payslip: ['05 Payroll', 'Payslip'], salary_certificate: ['06 Letters', 'Salary Certificate'],
  noc: ['06 Letters', 'NOC'], letter: ['06 Letters', 'Letter'],
  warning: ['07 Disciplinary', 'Warning'],
  training: ['08 Training & HSE', 'Training'], hse: ['08 Training & HSE', 'HSE'],
  resignation: ['09 Offboarding', 'Resignation'], clearance: ['09 Offboarding', 'Clearance'], final_settlement: ['09 Offboarding', 'Final Settlement'],
  other: ['99 Other', 'Other'],
};
const HR_DOC_TYPE_KEYS = Object.keys(HR_DOC_TYPES);
// the folder and file-name label of an employee attachment: no type (or an unknown one) → 99 Other
const hrTarget = key => HR_DOC_TYPES[key] || HR_DOC_TYPES.other;
module.exports = { HR_FOLDERS, HR_DOC_TYPES, HR_DOC_TYPE_KEYS, hrTarget };
