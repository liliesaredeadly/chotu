import { CUSTOMER_CODE_PATTERN, normalizeIndianMobile } from '@chotu/contracts';

export interface CustomerDraft {
  name: string;
  phone: string;
  customerCode: string;
}

export function validateCustomerDraft(draft: CustomerDraft, editing: boolean) {
  const name = draft.name.trim();
  const phone = normalizeIndianMobile(draft.phone);
  const customerCode = draft.customerCode.trim().toUpperCase();
  const errors = {
    name: name.length < 1 || name.length > 100,
    phone: !phone,
    customerCode: (editing || !!customerCode) && !CUSTOMER_CODE_PATTERN.test(customerCode),
  };
  return { name, phone, customerCode, errors, valid: !Object.values(errors).some(Boolean) };
}
