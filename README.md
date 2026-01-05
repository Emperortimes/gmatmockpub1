# GMAT Focus Edition Mock Test Platform

A full-stack Next.js application for GMAT Focus Edition practice tests with Supabase authentication and database.

## Features Implemented

### ✅ Authentication System
- **Login Page** (`/login`) - Email/password authentication via Supabase Auth
- **Signup Page** (`/signup`) - User registration with full name capture
- **Protected Routes** - Dashboard and Test Runner require authentication

### ✅ Dashboard
- Welcome page showing user information
- "Start Test" button that creates a new test session
- Overview of GMAT Focus Edition format

### ✅ Test Runner (`/test-runner`)
- Fetches all 3 seeded questions from Supabase
- Displays questions with proper formatting (HTML content)
- **Widget Support:**
  - **MCQ_STANDARD**: Standard multiple-choice questions with radio buttons (Quant & Verbal)
  - **TABLE_SORT_WIDGET**: Interactive sortable table with Yes/No matrix questions (Data Insights)
- Navigation: Previous/Next buttons
- Answer submission to `user_answers` table
- Progress tracking (Question X of 3)

### ✅ API Endpoints
- **POST /api/sessions** - Creates a new test session
- **GET /api/questions** - Fetches LIVE questions from database
- **POST /api/answers** - Submits user answers with basic correctness checking

## Database Schema

The Supabase database includes:
- `questions` - Stores question content, options, answer keys
- `test_sessions` - Tracks user test attempts
- `user_answers` - Logs individual answer submissions
- `stimuli` - Shared content (passages, MSR tabs)
- `users` - Managed by Supabase Auth

**Seeded Questions:**
1. **Quant (PS)** - Simple algebra problem (MCQ_STANDARD)
2. **Verbal (CR)** - Critical reasoning (MCQ_STANDARD)
3. **Data Insights (TA)** - Table Analysis with sortable columns (TABLE_SORT_WIDGET)

## Tech Stack

- **Frontend**: Next.js 14, React, Tailwind CSS, shadcn/ui
- **Backend**: Next.js API Routes
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth
- **UI Components**: Radix UI, Lucide Icons

## Environment Variables

```env
NEXT_PUBLIC_SUPABASE_URL=https://dusjsekixhplmfzhjsht.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_vhGLJGCLgKNysSf3Ou5Ddw_Ny5QbsCK
```

## Getting Started

1. **Sign Up**: Create an account at `/signup`
2. **Login**: Sign in at `/login`
3. **Start Test**: Click "Start Test" on the dashboard
4. **Take Test**: Answer questions and navigate using Previous/Next buttons

## Widget Types Explained

### MCQ_STANDARD Widget
- Standard radio button selection
- Used for Quant (Problem Solving) and Verbal (Critical Reasoning) questions
- Answer stored as integer index (e.g., "1" for option B)

### TABLE_SORT_WIDGET Widget
- Interactive sortable table (click column headers to sort)
- Matrix-style Yes/No questions below the table
- Used for Data Insights (Table Analysis) questions
- Answer stored as JSON object: `{"row_1": "Yes", "row_2": "No", "row_3": "Yes"}`

## Testing Results

✅ **Backend APIs**: All endpoints tested and working
- Session creation validates user_id foreign key
- Questions API returns 3 seeded questions with proper JSONB parsing
- Answers API validates session_id and calculates correctness

✅ **Database Integration**: Supabase connection verified
- JSONB fields properly handled (options_data, answer_key)
- Foreign key constraints working correctly
- Insert/Select operations functioning as expected

## What's NOT Implemented (Future Phases)

- ❌ Adaptive algorithm (difficulty level adjustment)
- ❌ Scoring engine (205-805 scale calculation)
- ❌ Timer functionality
- ❌ Bookmark feature
- ❌ Review mode with explanations
- ❌ Performance analytics
- ❌ Stimulus-based questions (Reading Comprehension, MSR)
- ❌ Additional widget types (TPA, GI, MSR_TAB)

## Current Scope

This MVP focuses on **verifying the frontend can correctly fetch and render different widget types** stored in the database. The test runner successfully:
- Authenticates users via Supabase Auth
- Creates test sessions with proper foreign key relationships
- Fetches questions and parses complex JSONB structures
- Renders MCQ_STANDARD and TABLE_SORT_WIDGET dynamically
- Saves answer selections to the database

## Next Steps

1. Implement additional widget types (TPA_WIDGET, GI_DROPDOWN_WIDGET, MSR_TAB_WIDGET)
2. Add timer functionality for each question
3. Build scoring engine with IRT calculations
4. Create review mode to show explanations
5. Implement adaptive algorithm for difficulty adjustment
6. Add analytics dashboard for performance tracking
