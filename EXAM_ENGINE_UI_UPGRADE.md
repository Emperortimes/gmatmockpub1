# Exam Engine UI Upgrade - Complete Documentation

## 🎯 Overview

The Test Runner has been upgraded to match the real GMAT Focus Edition interface with a professional exam header, persistent timer, and split-screen layout for stimulus-based questions.

## 🏗️ Architecture

### 1. Exam Header (Fixed Top)

**Design**:
- Fixed position at top of screen
- Dark grey background (`#1F2937` / `bg-gray-800`)
- White text for high contrast
- Three-section layout: Left | Center | Right

**Components**:

#### Left Section
```jsx
<div>Section: Quantitative Reasoning</div>
```
- Displays current section name (Quant, Verbal, DI)
- Maps section codes to full names

#### Center Section
```jsx
<div>Question {questionCount}</div>
```
- Shows current question number
- No "of Total" to avoid pressure (GMAT standard)

#### Right Section
- **Timer**: Countdown from 45:00
- **Hide/Show Toggle**: Eye icon to hide timer
- **Tools**:
  - Whiteboard icon (always visible)
  - Calculator icon (only visible for Data Insights section)

### 2. Timer Logic

**Initial Setup**:
```javascript
const [timeRemaining, setTimeRemaining] = useState(2700) // 45:00 in seconds
```

**Persistence Across Reloads**:
```javascript
const loadSessionInfo = async () => {
  const { data: session } = await supabase
    .from('test_sessions')
    .select('start_time')
    .eq('session_id', sessionId)
    .single()

  const startTime = new Date(session.start_time)
  const now = new Date()
  const elapsedSeconds = Math.floor((now - startTime) / 1000)
  const remaining = Math.max(0, 2700 - elapsedSeconds)
  setTimeRemaining(remaining)
}
```

**Countdown Logic**:
```javascript
useEffect(() => {
  const interval = setInterval(() => {
    setTimeRemaining((prev) => {
      if (prev <= 1) {
        clearInterval(interval)
        handleTimeExpired()
        return 0
      }
      return prev - 1
    })
  }, 1000)

  return () => clearInterval(interval)
}, [loading, testComplete])
```

**Auto-Submit on Expiry**:
```javascript
const handleTimeExpired = async () => {
  alert('Time expired! The test will now be submitted.')
  await finishTest()
}
```

**Visual Warnings**:
- Timer turns **red** when less than 5 minutes remaining
- Format: `MM:SS` (e.g., `45:00`, `04:59`, `00:30`)

### 3. Split-Screen Layout

**Condition**:
```javascript
const isSplitScreen = !!stimulus
```

If `currentQuestion.stimulus_id` exists → Load stimulus → Render split-screen

**Layout Structure**:
```
┌─────────────────────────────────────────────┐
│          EXAM HEADER (Fixed)                │
├──────────────────┬──────────────────────────┤
│                  │                          │
│  LEFT PANE       │  RIGHT PANE             │
│  (Stimulus)      │  (Question)             │
│  - Passage       │  - Question Text        │
│  - MSR Tabs      │  - Answer Options       │
│  - Scrollable    │  - Submit Button        │
│                  │                          │
└──────────────────┴──────────────────────────┘
```

**Split-Screen Component**:
```jsx
<div className="h-full flex">
  {/* Left: 50% width */}
  <div className="w-1/2 bg-white border-r-2 border-gray-300 overflow-y-auto p-8">
    <StimulusContent />
  </div>

  {/* Right: 50% width */}
  <div className="w-1/2 bg-gray-50 overflow-y-auto p-8">
    <QuestionContent />
  </div>
</div>
```

**Single Column Layout** (No Stimulus):
```jsx
<div className="h-full overflow-y-auto bg-gray-50">
  <div className="max-w-4xl mx-auto p-8">
    <QuestionContent />
  </div>
</div>
```

### 4. Stimulus Rendering

#### A. Loading Stimulus Data

```javascript
const loadStimulus = async (stimulusId) => {
  const { data } = await supabase
    .from('stimuli')
    .select('*')
    .eq('stimulus_id', stimulusId)
    .single()

  setStimulus(data)
}
```

#### B. MSR Tabs Widget

**Data Structure** (from `stimuli.content_json`):
```json
[
  {
    "tab_title": "Email",
    "body": "<p>Email content here...</p>"
  },
  {
    "tab_title": "Memo",
    "body": "<p>Memo content here...</p>"
  },
  {
    "tab_title": "Spreadsheet",
    "body": "<table>...</table>"
  }
]
```

**Component**:
```jsx
function MSRTabsWidget({ content }) {
  return (
    <Tabs defaultValue="0">
      <TabsList className="grid w-full">
        {content.map((tab, index) => (
          <TabsTrigger key={index} value={String(index)}>
            {tab.tab_title}
          </TabsTrigger>
        ))}
      </TabsList>
      {content.map((tab, index) => (
        <TabsContent key={index} value={String(index)}>
          <div dangerouslySetInnerHTML={{ __html: tab.body }} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
```

#### C. Passage Widget

**Data Structure**:
```json
{
  "text": "<p>Passage content...</p>"
}
```
or
```json
"<p>Passage content directly as string...</p>"
```

**Component**:
```jsx
function PassageWidget({ content }) {
  return (
    <div className="prose max-w-none">
      {typeof content === 'string' ? (
        <div dangerouslySetInnerHTML={{ __html: content }} />
      ) : (
        <div dangerouslySetInnerHTML={{ __html: content.text }} />
      )}
    </div>
  )
}
```

### 5. Visual Design Details

#### Color Scheme

**Exam Header**:
- Background: `#1F2937` (gray-800)
- Text: White
- Hover states: gray-700

**Main Content**:
- Left pane (stimulus): White background
- Right pane (question): Light gray (`bg-gray-50`)
- Divider: 2px gray border

**Timer Colors**:
- Normal: White text
- Warning (<5 min): Red (`text-red-400`)

#### Icons

- **Whiteboard**: `Edit3` icon (Lucide)
- **Calculator**: `Calculator` icon (Lucide)
- **Hide Timer**: `EyeOff` icon
- **Show Timer**: `Eye` icon

#### Spacing

- Header height: 64px (py-4)
- Main content: `mt-16` to account for fixed header
- Panes padding: `p-8`
- Content max-width: `max-w-4xl` (single column)

### 6. Component Architecture

```
TestRunnerContent (Main)
├── ExamHeader (Fixed)
│   ├── Section Name
│   ├── Question Counter
│   └── Timer & Tools
│
├── SplitScreenLayout (Conditional)
│   ├── LeftPane (Stimulus)
│   │   ├── MSRTabsWidget
│   │   └── PassageWidget
│   └── RightPane (Question)
│       └── QuestionContent
│
└── SingleColumnLayout (Alternative)
    └── QuestionContent
        ├── Question Text
        ├── MCQWidget or TableAnalysisWidget
        └── Submit Button
```

## 🔧 Implementation Details

### Timer Persistence Logic

**Problem**: Timer resets on page reload  
**Solution**: Calculate elapsed time from `start_time` in database

**Flow**:
1. User starts test → `start_time` saved in `test_sessions`
2. Question loads → Calculate `elapsed = now - start_time`
3. Set `timeRemaining = 2700 - elapsed`
4. Continue countdown from correct position

**Edge Cases**:
- If `elapsed > 2700` → Set `timeRemaining = 0` → Auto-submit
- If browser closed → On return, timer resumes from correct time
- If multiple tabs → Each shows correct independent countdown

### Auto-Submit Mechanism

**Trigger**: Timer reaches 00:00  
**Action**: Call `handleTimeExpired()`

```javascript
const handleTimeExpired = async () => {
  alert('Time expired! The test will now be submitted.')
  await finishTest()
}
```

**Flow**:
1. Show alert to user
2. Call `/api/finish-test` endpoint
3. Calculate all scores
4. Mark session as COMPLETED
5. Show score screen

### Split-Screen Detection

**Logic**:
```javascript
// Check if question has associated stimulus
const isSplitScreen = !!currentQuestion.stimulus_id

// If yes, load stimulus
if (currentQuestion.stimulus_id) {
  await loadStimulus(currentQuestion.stimulus_id)
}
```

**Database Relationships**:
```sql
-- questions table
stimulus_id UUID REFERENCES stimuli(stimulus_id)

-- stimuli table
type stimulus_type_enum ('PASSAGE', 'MSR_TABS')
content_json JSONB
```

## 🧪 Testing Scenarios

### Scenario 1: Timer Countdown
1. Start test
2. Observe timer counting down from 45:00
3. Verify format is `MM:SS`
4. Check updates every second

### Scenario 2: Timer Persistence
1. Start test, wait 2 minutes (timer at 43:00)
2. Reload page
3. Verify timer resumes at 43:00 (not 45:00)

### Scenario 3: Timer Expiry
1. Manually set `start_time` to 46 minutes ago in database
2. Load test
3. Verify timer shows 00:00
4. Verify auto-submit triggers

### Scenario 4: Timer Hide/Show
1. Click "Hide" button
2. Verify timer disappears
3. Click "Show" button (eye icon)
4. Verify timer reappears

### Scenario 5: Split-Screen Layout
1. Load question WITH `stimulus_id`
2. Verify left pane shows stimulus content
3. Verify right pane shows question
4. Verify vertical divider exists

### Scenario 6: Single Column Layout
1. Load question WITHOUT `stimulus_id`
2. Verify single centered column
3. Verify no split-screen

### Scenario 7: MSR Tabs
1. Load question with MSR stimulus
2. Verify tabs render (Email, Memo, etc.)
3. Click each tab
4. Verify content switches

### Scenario 8: Calculator Visibility
1. In QUANT section → No calculator icon
2. In VERBAL section → No calculator icon
3. In DI section → Calculator icon visible

## 📐 Responsive Design

### Desktop (≥1024px)
- Split-screen: 50/50 split
- Exam header: Full width, all items visible
- Tools: Icons with spacing

### Tablet (768-1023px)
- Split-screen: 50/50 split (tighter)
- Exam header: Slightly condensed
- Tools: Icons maintained

### Mobile (<768px)
- Split-screen: Stacked (left on top, right below)
- Exam header: Compact layout
- Timer: Smaller font
- Tools: Reduced spacing

## 🚀 Future Enhancements

### Phase 2 Features

1. **Whiteboard Tool**
   - Modal overlay with canvas
   - Drawing tools (pen, eraser, colors)
   - Save/clear functionality

2. **Calculator Tool**
   - On-screen calculator
   - Basic and scientific modes
   - DI section only

3. **Pause/Resume**
   - Pause button in header
   - Timer stops
   - Resume from exact time

4. **Section Transitions**
   - Automatic move to next section
   - Break screen between sections
   - Section-specific timers

5. **Question Navigation**
   - Review screen at end
   - Jump to specific questions
   - Mark for review flag

6. **Answer Review**
   - Before submit: Review all answers
   - Change answers before submit
   - Unanswered question warnings

## 📁 Database Schema Impact

### test_sessions Table

**Required Fields**:
- `start_time` - TIMESTAMP - For timer calculations
- `current_section` - ENUM - For header display and calculator visibility
- `snapshot_data` - JSONB - For adaptive difficulty tracking

**Calculated Fields**:
```javascript
// Elapsed time (seconds)
elapsed = (now - start_time) / 1000

// Remaining time (seconds)
remaining = max(0, 2700 - elapsed)
```

### questions Table

**Required Fields**:
- `stimulus_id` - UUID - Foreign key to stimuli table
- `rendering_type` - ENUM - Widget type
- `section` - ENUM - For section name display

### stimuli Table

**Required Fields**:
- `stimulus_id` - UUID - Primary key
- `type` - ENUM ('PASSAGE', 'MSR_TABS')
- `content_json` - JSONB - Stimulus content

## 🎨 Styling Guide

### Exam Header
```css
bg-gray-800     /* Background */
text-white      /* Text color */
px-6 py-4       /* Padding */
fixed top-0     /* Position */
z-50            /* Z-index */
shadow-lg       /* Shadow */
```

### Timer
```css
text-lg font-mono font-bold  /* Size & font */
text-red-400    /* Warning color (<5 min) */
```

### Split-Screen Divider
```css
border-r-2 border-gray-300   /* 2px gray border */
```

### Content Areas
```css
overflow-y-auto    /* Scrollable */
p-8                /* Padding */
bg-white           /* Left pane */
bg-gray-50         /* Right pane */
```

## ✅ Verification Checklist

- [x] Fixed exam header implemented
- [x] Section name displays correctly
- [x] Question counter shows current question
- [x] Timer counts down from 45:00
- [x] Timer persists across reloads
- [x] Timer calculates elapsed time from start_time
- [x] Timer auto-submits at 00:00
- [x] Timer hide/show toggle works
- [x] Timer turns red at <5 minutes
- [x] Whiteboard icon displays
- [x] Calculator icon shows for DI section only
- [x] Split-screen layout renders when stimulus exists
- [x] Single column layout renders when no stimulus
- [x] MSR tabs widget implemented
- [x] Passage widget implemented
- [x] Vertical divider between panes
- [x] Scrolling works independently in each pane
- [x] Responsive design for mobile

## 🎓 Summary

The Exam Engine UI is now **fully upgraded** to match the GMAT Focus Edition interface:

✅ **Professional Exam Header** - Fixed top bar with section, question, timer, and tools  
✅ **Persistent Timer** - Calculates from start_time, survives reloads  
✅ **Auto-Submit** - Triggers at 00:00  
✅ **Split-Screen Layout** - Left pane (stimulus) + Right pane (question)  
✅ **Stimulus Support** - MSR Tabs and Passages  
✅ **Conditional Calculator** - Shows for DI section only  
✅ **Responsive Design** - Works on all devices  

**The test runner now provides an authentic GMAT testing experience!** 🎯📝
