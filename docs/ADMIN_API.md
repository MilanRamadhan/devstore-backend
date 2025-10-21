# Admin API Documentation

## Seller Application Management

### 1. List Seller Applications

**GET** `/api/admin/seller-applications`

Query parameters:

- `status` (optional): Filter by status (`pending`, `approved`, `rejected`)

**Headers:**

```
Authorization: Bearer <admin_token>
```

**Response:**

```json
{
  "ok": true,
  "data": [
    {
      "id": "uuid",
      "user_id": "uuid",
      "store_name": "DevStore Official",
      "payout_bank": "BCA",
      "payout_account": "1234567890",
      "bio": "Jual produk digital berkualitas",
      "status": "pending",
      "reviewed_at": null,
      "reviewed_by": null,
      "created_at": "2025-01-20T10:00:00Z",
      "updated_at": "2025-01-20T10:00:00Z",
      "profiles": {
        "email": "user@example.com",
        "display_name": "John Doe"
      }
    }
  ]
}
```

### 2. Approve/Reject Application

**PATCH** `/api/admin/seller-applications/:id`

**Headers:**

```
Authorization: Bearer <admin_token>
```

**Body:**

```json
{
  "action": "approve" // or "reject"
}
```

**Response (Success - Approve):**

```json
{
  "ok": true,
  "data": {
    "message": "Application approved successfully",
    "application": {
      "id": "uuid",
      "user_id": "uuid",
      "store_name": "DevStore Official",
      "status": "approved",
      "reviewed_at": "2025-01-20T11:00:00Z",
      "reviewed_by": "admin_uuid"
    }
  }
}
```

**Response (Success - Reject):**

```json
{
  "ok": true,
  "data": {
    "message": "Application rejected successfully",
    "application": {
      "id": "uuid",
      "status": "rejected",
      "reviewed_at": "2025-01-20T11:00:00Z"
    }
  }
}
```

**Error Responses:**

403 Forbidden (Non-admin):

```json
{
  "ok": false,
  "message": "Admin access required"
}
```

404 Not Found:

```json
{
  "ok": false,
  "message": "Application not found"
}
```

400 Bad Request (Already processed):

```json
{
  "ok": false,
  "message": "Application already approved"
}
```

## How Approval Works

When admin approves an application:

1. Application status is updated to `approved`
2. User's profile is automatically updated:
   - `role` → `"seller"`
   - `store_name` → from application
   - `payout_bank` → from application
   - `payout_account` → from application
   - `bio` → from application (if provided)
3. User can now create products

## Testing Admin Features

### 1. Set User as Admin (Run in Supabase SQL Editor)

```sql
UPDATE profiles
SET role = 'admin'
WHERE email = 'your-admin@example.com';
```

### 2. Test Flow

1. **User submits application:**

   ```bash
   POST /api/profile/apply-seller
   Authorization: Bearer <user_token>
   {
     "store_name": "My Store",
     "payout_bank": "BCA",
     "payout_account": "1234567890",
     "bio": "Bio toko"
   }
   ```

2. **Admin lists pending applications:**

   ```bash
   GET /api/admin/seller-applications?status=pending
   Authorization: Bearer <admin_token>
   ```

3. **Admin approves application:**

   ```bash
   PATCH /api/admin/seller-applications/<application_id>
   Authorization: Bearer <admin_token>
   {
     "action": "approve"
   }
   ```

4. **User's role is now "seller"** and can create products.

## Security Notes

- All admin endpoints require authentication via Bearer token
- Admin role is checked via `requireAdmin` middleware
- RLS policies ensure data isolation:
  - Users can only view their own applications
  - Admins can view/update all applications
- Application can only be processed once (pending → approved/rejected)
