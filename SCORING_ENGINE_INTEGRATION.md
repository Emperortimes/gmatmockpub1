# GMAT Scoring Engine Integration - Complete

## 🎯 Overview

The GMAT Focus Edition Scoring Engine has been fully integrated into the application. The system now implements:

1. **Step-Adaptive Question Selection** - Questions adjust difficulty based on performance
2. **Level-Based Scoring** - Points awarded based on difficulty level (1-5 points)
3. **Section Scoring** - Raw points mapped to scaled scores (60-90)
4. **Total Score Calculation** - Three section scores combined into total score (205-805)

## 🏗️ Architecture

### Files Created/Modified

1. **`/app/lib/utils/scoringEngine.ts`** (NEW)
   - Core scoring logic
   - Adaptive selection algorithm
   - Score mapping tables
   - Utility functions

2. **`/app/app/api/[[...path]]/route.js`** (UPDATED)
   - New endpoints for adaptive testing
   - Integration with scoring engine
   - Session state management

3. **`/app/app/test-runner/page.js`** (UPDATED)
   - One-question-at-a-time interface
   - Real-time difficulty level display
   - Score display screen

## 📊 How the Adaptive System Works

### Question Flow

```
Start Test
    ↓
Question 1 (Level 3 - Medium) ← Starting point
    ↓
User answers CORRECT
    ↓
Question 2 (Level 4 - Hard) ← Difficulty increased by +1
    ↓
User answers INCORRECT
    ↓
Question 3 (Level 3 - Medium) ← Difficulty decreased by -1
    ↓
Continue until no more questions...
    ↓
Calculate Scores & Display Results
```

### Adaptive Logic Rules

| Current Level | Answer Result | Next Level |
|--------------|---------------|------------|
| Any (first Q) | N/A | **3** (Start) |
| 1 | Correct | **2** |
| 1 | Incorrect | **1** (stays) |
| 2 | Correct | **3** |
| 2 | Incorrect | **1** |
| 3 | Correct | **4** |
| 3 | Incorrect | **2** |
| 4 | Correct | **5** |
| 4 | Incorrect | **3** |
| 5 | Correct | **5** (stays) |
| 5 | Incorrect | **4** |

## 🔢 Scoring System

### Points Per Level

- **Level 1** (Easiest): +1 point if correct
- **Level 2**: +2 points if correct
- **Level 3** (Medium): +3 points if correct
- **Level 4**: +4 points if correct
- **Level 5** (Hardest): +5 points if correct

**Incorrect answers**: 0 points (but don't subtract)

### Section Score Calculation

1. **Base Points**: Sum of points from correct answers
2. **Penalty**: -3 points per unanswered question
3. **Raw Score**: Base Points + Penalty
4. **Scaled Score**: Map raw score to 60-90 using conversion table

#### Score Mapping Table

| Raw Points | Scaled Score |
|-----------|--------------|
| 85+ | 85-90 |
| 65-84 | 78-84 |
| 45-64 | 70-77 |
| 0-44 | 60-69 |

### Total Score Calculation

```
Total Score = f(Quant Score + Verbal Score + DI Score)
```

- Minimum: 60 + 60 + 60 = 180 → **205**
- Maximum: 90 + 90 + 90 = 270 → **805**
- Always ends in **5** (e.g., 605, 710, 805)

## 🔌 API Endpoints

### 1. POST /api/sessions
Creates a new test session with initial difficulty level (3).

**Request:**
```json
{
  "userId": "uuid",
  "userEmail": "user@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "sessionId": "uuid"
}
```

**Snapshot Initialized:**
```json
{
  "current_difficulty": 3,
  "question_count": 0,
  "answered_question_ids": []
}
```

### 2. GET /api/questions/next?sessionId=uuid
Fetches the next question based on current difficulty level.

**Response:**
```json
{
  "success": true,
  "question": { ... },
  "currentDifficulty": 3
}
```

**Logic:**
- Reads `current_difficulty` from session snapshot
- Fetches LIVE question at that difficulty
- Excludes already-answered questions
- Falls back to adjacent levels if none available

### 3. POST /api/answers
Submits answer and calculates next difficulty level.

**Request:**
```json
{
  "sessionId": "uuid",
  "questionId": "uuid",
  "selectedOptions": "1" or {"row_1": "Yes", ...}
}
```

**Response:**
```json
{
  "success": true,
  "isCorrect": true,
  "nextDifficulty": 4,
  "currentDifficulty": 3
}
```

**What Happens:**
1. Checks if answer is correct
2. Calls `selectNextQuestion(currentLevel, isCorrect)`
3. Updates session snapshot with new difficulty
4. Saves answer to `user_answers` table
5. Returns next difficulty to frontend

### 4. POST /api/finish-test
Calculates final scores when test is complete.

**Request:**
```json
{
  "sessionId": "uuid"
}
```

**Response:**
```json
{
  "success": true,
  "scores": {
    "quant": {
      "scaledScore": 75,
      "rawPoints": 8,
      "basePoints": 11,
      "unansweredPenalty": -3,
      "answersProvided": 2,
      "requiredQuestions": 3
    },
    "verbal": { ... },
    "dataInsights": { ... },
    "total": 605
  }
}
```

**What Happens:**
1. Fetches all answers for session
2. Groups answers by section (QUANT, VERBAL, DI)
3. Calls `calculateSectionScore()` for each section
4. Calls `calculateTotalScore()` to get 205-805 score
5. Updates `test_sessions` table with all scores
6. Marks session as COMPLETED

## 🎮 User Experience

### During Test

1. **Question Header**: Shows current difficulty level badge
   ```
   Question 2 | Section: VERBAL | Type: CR | Level 4
   ```

2. **Single Question View**: One question at a time
   - User selects answer
   - Clicks "Submit & Next"
   - Next question loads automatically

3. **Adaptive Feedback**: Console logs show correctness
   ```
   Answer Correct! Next difficulty: 4
   ```

### After Test

**Score Screen Displays:**

1. **Total Score** (large, centered)
   - Range: 205-805
   - Example: **605**

2. **Section Scores** (3 cards)
   - Quantitative: 75
   - Verbal: 78
   - Data Insights: 72

3. **Score Breakdown** (detailed)
   - Raw points per section
   - Penalties applied
   - Questions answered

## 💾 Database Schema Changes

### test_sessions.snapshot_data

Now stores adaptive state:

```json
{
  "current_difficulty": 4,
  "question_count": 5,
  "answered_question_ids": ["uuid1", "uuid2", "uuid3"]
}
```

### Scores Stored

- `score_quant` (60-90)
- `score_verbal` (60-90)
- `score_di` (60-90)
- `total_score` (205-805)
- `status` = 'COMPLETED'
- `end_time` = timestamp

## 🧪 Testing the Adaptive System

### Test Case 1: All Correct Answers

**Path:**
- Q1 (Level 3) → Correct → Q2 (Level 4) → Correct → Q3 (Level 5)

**Expected Score:**
- Raw Points: 3 + 4 + 5 = 12
- Penalty: 0 (all answered)
- Scaled Score: **85-90** range

### Test Case 2: All Incorrect Answers

**Path:**
- Q1 (Level 3) → Incorrect → Q2 (Level 2) → Incorrect → Q3 (Level 1)

**Expected Score:**
- Raw Points: 0
- Penalty: 0 (all answered)
- Scaled Score: **60** (minimum)

### Test Case 3: Mixed Performance

**Path:**
- Q1 (Level 3) → Correct → Q2 (Level 4) → Incorrect → Q3 (Level 3)

**Expected Score:**
- Raw Points: 3 + 0 + ? (depends on Q3)
- Demonstrates adaptive adjustment

## 🐛 Troubleshooting

### Issue: Questions don't increase in difficulty

**Check:**
1. Verify answer is actually correct
2. Check browser console for `nextDifficulty` log
3. Inspect session snapshot in database:
   ```sql
   SELECT snapshot_data FROM test_sessions WHERE session_id = 'uuid';
   ```

### Issue: No questions available at difficulty level

**Solution:**
- System automatically falls back to any available question
- Add more questions at various difficulty levels to database

### Issue: Score shows 60 for all sections

**Check:**
1. Verify questions have correct `difficulty_level` (1-5)
2. Check `user_answers` table for `is_correct` values
3. Ensure `points_awarded` matches difficulty level

## 🚀 Next Steps

### Phase 2 Enhancements

1. **Timer Functionality**
   - Track time per question
   - Show remaining time
   - Auto-submit on timeout

2. **Section Transitions**
   - Move from QUANT → VERBAL → DI
   - Show section completion screen

3. **Review Mode**
   - Show correct answers
   - Display explanations
   - Review all questions

4. **Analytics Dashboard**
   - Performance by topic
   - Accuracy by difficulty level
   - Time spent analysis

5. **Additional Widgets**
   - Two-Part Analysis (TPA)
   - Graphics Interpretation (GI)
   - Multi-Source Reasoning (MSR)

## 📝 Code Examples

### Using the Scoring Engine Directly

```typescript
import { selectNextQuestion, calculateSectionScore } from '@/lib/utils/scoringEngine'

// Determine next difficulty
const nextLevel = selectNextQuestion(3, true) // Correct at Level 3 → Returns 4

// Calculate section score
const answers = [
  { difficultyLevel: 3, isCorrect: true },  // +3 points
  { difficultyLevel: 4, isCorrect: false }, // +0 points
  { difficultyLevel: 3, isCorrect: true }   // +3 points
]

const result = calculateSectionScore(answers, { 
  requiredQuestions: 3, 
  penaltyPerMissing: 3 
})

console.log(result.scaledScore) // 60-90
```

### Simulating a Test Path

```typescript
import { simulateTestPath } from '@/lib/utils/scoringEngine'

const responses = [true, true, false, true, false]
const levels = simulateTestPath(responses)
// Returns: [3, 4, 5, 4, 5, 4]
```

## ✅ Verification Checklist

- [x] Scoring engine TypeScript file created
- [x] API endpoints updated with adaptive logic
- [x] Test runner uses one-question-at-a-time flow
- [x] Difficulty level displayed in UI
- [x] Answers trigger next difficulty calculation
- [x] Session snapshot stores current difficulty
- [x] Next question fetched based on difficulty
- [x] Finish test calculates all scores
- [x] Score screen displays results
- [x] Total score calculated (205-805)

## 🎓 Summary

The GMAT Scoring Engine is now **fully operational**. The system:

✅ Starts at Level 3  
✅ Increases difficulty by +1 for correct answers  
✅ Decreases difficulty by -1 for incorrect answers  
✅ Awards points based on difficulty (1-5)  
✅ Calculates scaled scores (60-90)  
✅ Computes total score (205-805)  
✅ Displays comprehensive results  

**Test it now**: Sign up → Start Test → Answer questions → See your adaptive path and final score!
