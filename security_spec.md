# RestoFlow Security Specification (Phase 0)

## 1. Data Invariants

1. **Tenant Isolation**: Every subcollection record (`categories`, `menuItems`, `tables`, `tableTokens`, `orders`, `serviceRequests`, `payments`, `staffInvites`, `staffActivity`, `settings`) is nested under `restaurants/{restaurantId}` and carries `restaurantId == restaurantId`.
2. **Role Authority**: Staff permissions are derived strictly from `restaurants/{restaurantId}/members/{request.auth.uid}` where `isActive == true`. Client-supplied role claims are ignored.
3. **Table QR Token Binding**: Anonymous customers can create orders, service requests, or unverified UPI payment submissions ONLY when `tableTokens/{incoming.tableToken}` exists, `isActive == true`, and `tableId == incoming.tableId`.
4. **Order Immutability for Diners**: Diners cannot edit order items, prices, taxes, or payment statuses after creation.
5. **Payment Verification Boundary**: Customers can only create payments with `method: 'upi'` and `status: 'unverified'`. Only authorized cashiers, managers, admins, or owners can transition a payment to `paid`, `partially_paid`, or `refunded`.
6. **Verified Email for Invites**: Email-matched invite acceptance requires `request.auth.token.email_verified == true`.

## 2. Adversarial Payloads ("Dirty Dozen")

1. **Cross-Tenant Order Read**: Diner from Restaurant A tries `get(/restaurants/restB/orders/ord1)` -> `PERMISSION_DENIED`.
2. **Table Spoofing via URL**: Diner with Table 1 QR token submits `tableId: 'tbl_2'` in order create -> `PERMISSION_DENIED`.
3. **Deactivated Table QR**: Diner submits order using a deactivated `tableTokens/{token}` -> `PERMISSION_DENIED`.
4. **Customer Self-Paid UPI Spoof**: Diner submits payment with `status: 'paid'` -> `PERMISSION_DENIED`.
5. **Customer Order Price Tampering**: Diner updates `orders/{orderId}` with `totalAmount: 1` -> `PERMISSION_DENIED`.
6. **Privilege Escalation**: Kitchen staff updates `members/{uid}` to `role: 'owner'` -> `PERMISSION_DENIED`.
7. **Unauthorized Restaurant Ownership Claim**: User B sets `members/{userB}` as `owner` on Restaurant A -> `PERMISSION_DENIED`.
8. **Shadow Field Injection**: Client creates order with extra ghost field `isAdminApproved: true` -> `PERMISSION_DENIED`.
9. **List Scraping on Table Tokens**: Guest calls `list(/restaurants/restA/tableTokens)` to harvest all table QR tokens -> `PERMISSION_DENIED`.
10. **PII Leak on Users**: Authenticated user A reads `users/{userB}` -> `PERMISSION_DENIED`.
11. **Unverified Email Invite Spoof**: User with `email_verified: false` attempts to claim email-matched invite -> `PERMISSION_DENIED`.
12. **Resource Exhaustion / ID Poisoning**: Client writes 2KB string into `tableId` or `name` -> `PERMISSION_DENIED`.
