# Fixes Applied - POST /api/sessions Error

## Problem
Getting 520 Server Error when clicking "Start Test" button. The error was caused by two issues:

1. **Invalid test_id**: Frontend was sending a hardcoded dummy test ID that didn't exist in the database
2. **Missing user records**: The `test_sessions` table references a custom `users` table, but Supabase Auth stores users in a separate `auth.users` table, causing foreign key constraint violations

## Solutions Implemented

### 1. Auto-Select Active Test ✅

**File**: `/app/app/api/[[...path]]/route.js`

Updated the `createSession` function to automatically select an active test if no `testId` is provided:

```javascript
// Auto-select active test if no testId provided
if (!testId) {
  const { data: activeTest, error: testError } = await supabase
    .from('tests')
    .select('test_id')
    .eq('is_active', true)
    .limit(1)
    .single()

  if (testError || !activeTest) {
    return NextResponse.json(
      { success: false, error: 'No active tests available' },
      { status: 404 }
    )
  }

  testId = activeTest.test_id
}
```

**Benefits:**
- No need to hardcode test IDs in frontend
- Queries database for first active test
- Returns clear 404 error if no tests available
- Works automatically when you add tests to the database

### 2. Sync Users Between Auth and Custom Table ✅

**Problem**: Supabase Auth creates users in `auth.users` (managed by Supabase), but your schema has a separate `users` table that `test_sessions` references via foreign key.

**Solution**: Implemented a two-layer approach:

#### A. Helper Function in API (Backend Sync)

**File**: `/app/app/api/[[...path]]/route.js`

```javascript
async function ensureUserExists(userId, userEmail = null) {
  // Check if user exists in custom users table
  const { data: existingUser } = await supabase
    .from('users')
    .select('user_id')
    .eq('user_id', userId)
    .single()

  if (existingUser) {
    return true // User already exists
  }

  // Create user record if missing
  const { error } = await supabase
    .from('users')
    .insert({
      user_id: userId,
      email: userEmail || `user_${userId}@example.com`,
      password_hash: 'managed_by_supabase_auth', // Placeholder
      role: 'STUDENT',
    })

  return !error
}
```

This function is called **before creating a test session** to ensure the user exists in the custom `users` table.

#### B. Signup Integration (Frontend Sync)

**File**: `/app/app/signup/page.js`

```javascript
// Step 1: Create Supabase Auth user
const { data: authData, error: authError } = await supabase.auth.signUp({...})

// Step 2: Create corresponding record in custom users table
if (authData.user) {
  await supabase
    .from('users')
    .insert({
      user_id: authData.user.id,
      email: email,
      password_hash: 'managed_by_supabase_auth',
      full_name: fullName,
      role: 'STUDENT',
    })
}
```

This ensures new signups immediately create a record in both tables.

#### C. Dashboard sends email

**File**: `/app/app/dashboard/page.js`

Updated to send user email along with userId so the backend can create the user record with proper details:

```javascript
body: JSON.stringify({
  userId: user.id,
  userEmail: user.email, // Added
})
```

## Testing

### For New Users (Sign Up):
1. Go to `/signup`
2. Create new account
3. Click "Start Test" on dashboard
4. ✅ Should work - user record created during signup

### For Existing Users (Already Logged In):
1. Click "Start Test" on dashboard
2. ✅ Should work - `ensureUserExists` creates user record if missing
3. Subsequent clicks work instantly (user already in table)

## Error Handling

### Scenario 1: No Active Tests
**Error**: `{ "success": false, "error": "No active tests available" }`  
**Status**: 404  
**Solution**: Create a test in Supabase:

```sql
INSERT INTO tests (title, mode, is_active)
VALUES ('Official Mock Test 1', 'FULL_MOCK', true);
```

### Scenario 2: User Creation Fails
**Behavior**: Session creation will fail with foreign key error  
**Check**: Look for `Error ensuring user exists` or `Error creating user record` in logs  
**Solution**: Verify `users` table permissions in Supabase RLS policies

## Database Schema Notes

The custom `users` table requires:
- `user_id` (UUID) - Must match Supabase Auth user ID
- `email` (VARCHAR) - User's email
- `password_hash` (VARCHAR) - We use placeholder 'managed_by_supabase_auth'
- `full_name` (VARCHAR, optional)
- `role` (VARCHAR) - Defaults to 'STUDENT'

**Why password_hash?** The schema requires it, but actual password management is handled by Supabase Auth. We store a placeholder value.

## Files Modified

1. `/app/app/api/[[...path]]/route.js`
   - Added `ensureUserExists()` helper
   - Updated `createSession()` to auto-select test
   - Added password_hash to user creation

2. `/app/app/dashboard/page.js`
   - Removed hardcoded testId
   - Added userEmail to API call
   - Added error alert for better UX

3. `/app/app/signup/page.js`
   - Added custom users table insert
   - Added password_hash placeholder

## Next Steps

If you still encounter errors:

1. **Check Supabase RLS Policies**: Ensure `users` and `tests` tables allow inserts
2. **Verify Test Exists**: Run `SELECT * FROM tests WHERE is_active = true`
3. **Check Logs**: Look for `ensureUserExists` errors in server logs
4. **Test New Signup**: Create a fresh account to verify full flow
