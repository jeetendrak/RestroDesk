// Security rules verification matrix aligned with security_spec.md.
// Intended for execution against the Firebase Local Emulator Suite (@firebase/rules-unit-testing).

export interface DirtyDozenCase {
  id: string;
  description: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TEST_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Cross-tenant order read by non-member',
    targetPath: 'restaurants/rest_b/orders/ord_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Table ID spoofing using another table QR token',
    targetPath: 'restaurants/rest_a/orders/ord_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Order placement against deactivated table token',
    targetPath: 'restaurants/rest_a/orders/ord_inactive',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Customer attempting to submit payment directly as paid',
    targetPath: 'restaurants/rest_a/payments/pay_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Customer attempting to modify order totalAmount after submission',
    targetPath: 'restaurants/rest_a/orders/ord_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Kitchen staff attempting privilege escalation to owner',
    targetPath: 'restaurants/rest_a/members/kitchen_uid',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'External user assigning themselves owner of existing restaurant',
    targetPath: 'restaurants/rest_a/members/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Shadow field injection on order creation',
    targetPath: 'restaurants/rest_a/orders/ord_shadow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Listing tableTokens to enumerate active QR tokens',
    targetPath: 'restaurants/rest_a/tableTokens',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Cross-user PII read on users collection',
    targetPath: 'users/other_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Accepting staff invite with unverified email token',
    targetPath: 'restaurants/rest_a/members/spoof_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'ID poisoning with oversized invalid document ID',
    targetPath: 'restaurants/rest_a/categories/' + 'x'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
];
