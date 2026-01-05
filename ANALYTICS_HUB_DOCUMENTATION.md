# Analytics Hub (Zone B) - Complete Documentation

## 🎯 Overview

The Analytics Hub is a comprehensive dashboard that allows students to track their GMAT performance over time. It provides visual insights into score trends, section-wise weaknesses, and detailed test history.

## 📊 Features Implemented

### 1. Summary Cards (Top Row)

Three key metrics displayed prominently:

- **Highest Score**: Best total score achieved (out of 805)
- **Tests Taken**: Total number of completed test sessions
- **Average Score**: Mean total score across all attempts

### 2. Performance Trend Chart

**Type**: Line Chart  
**Purpose**: Track score improvement over time  
**Axes**:
- X-Axis: Test number and date
- Y-Axis: Total Score (205-805 scale)

**Features**:
- Shows progression from oldest to newest test
- Visual trend line to identify improvement or decline
- Tooltips show exact scores and dates
- Responsive design for mobile and desktop

### 3. Section Comparison Charts

#### Average Section Performance (Left)
**Type**: Bar Chart  
**Purpose**: Identify weakest sections overall  
**Data**: Average scores for Quant, Verbal, and Data Insights (60-90 scale)

**Color Coding**:
- Blue: Quantitative
- Green: Verbal  
- Purple: Data Insights

#### Most Recent Test Performance (Right)
**Type**: Bar Chart  
**Purpose**: Show latest test breakdown  
**Data**: Section scores from the most recent completed test

### 4. Test History Table

**Purpose**: Detailed record of all completed tests  
**Columns**:
- Date & Time of completion
- Total Score (205-805)
- Quantitative Score (60-90)
- Verbal Score (60-90)
- Data Insights Score (60-90)

**Sorting**: Most recent tests first (descending by end_time)

### 5. Empty State

**Displays when**: User has not completed any tests yet  
**Content**:
- Friendly message
- "Take Your First Test" call-to-action button
- Icon illustration

## 🔧 Technical Implementation

### Libraries Used

```bash
yarn add recharts
```

**Recharts Components**:
- `LineChart` - Performance trend
- `BarChart` - Section comparisons
- `CartesianGrid` - Grid lines
- `XAxis`, `YAxis` - Axes
- `Tooltip` - Hover information
- `Legend` - Chart legend
- `ResponsiveContainer` - Responsive sizing

### Database Queries

```javascript
// Fetch all completed sessions for current user
const { data: completedSessions } = await supabase
  .from('test_sessions')
  .select('*')
  .eq('user_id', userId)
  .eq('status', 'COMPLETED')
  .order('end_time', { ascending: false })
```

### Data Transformations

#### Performance Trend Data
```javascript
const getTrendData = () => {
  return sessions
    .slice()
    .reverse() // Oldest to newest for progression
    .map((session, index) => ({
      testNumber: `Test ${index + 1}`,
      date: new Date(session.end_time).toLocaleDateString(),
      score: session.total_score || 0,
    }))
}
```

#### Section Averages
```javascript
const getSectionData = () => {
  // Calculate average for each section
  const avgQuant = Math.round(
    sessions.map(s => s.score_quant).reduce((a, b) => a + b, 0) / sessions.length
  )
  // ... similar for verbal and DI
  
  return [
    { section: 'Quantitative', score: avgQuant, fill: '#3b82f6' },
    { section: 'Verbal', score: avgVerbal, fill: '#10b981' },
    { section: 'Data Insights', score: avgDI, fill: '#8b5cf6' },
  ]
}
```

## 🎨 UI Components

### Color Scheme

**Summary Cards**:
- Highest Score: Yellow (`text-yellow-600`)
- Tests Taken: Blue (`text-blue-600`)
- Average Score: Green (`text-green-600`)

**Charts**:
- Quantitative: Blue (`#3b82f6`)
- Verbal: Green (`#10b981`)
- Data Insights: Purple (`#8b5cf6`)

### Responsive Design

- **Desktop**: Full 3-column layout for summary cards
- **Tablet**: 2-column grid for section charts
- **Mobile**: Single column stack

### Icons Used

- `TrendingUp` - Average Score
- `Target` - Highest Score
- `BookOpen` - Tests Taken
- `Activity` - Empty state
- `ArrowLeft` - Back navigation

## 🚀 Navigation Integration

### Dashboard Integration

Updated `/app/dashboard/page.js`:

```jsx
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
  <Button onClick={handleStartTest} size="lg">
    Start Test
  </Button>
  <Button onClick={() => router.push('/analytics')} variant="outline">
    View Analytics
  </Button>
</div>
```

### Test Complete Integration

Updated `/app/test-runner/page.js`:

```jsx
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
  <Button onClick={() => router.push('/analytics')} variant="outline">
    View Analytics
  </Button>
  <Button onClick={() => router.push('/dashboard')}>
    Back to Dashboard
  </Button>
</div>
```

## 📐 Chart Specifications

### Performance Trend Line Chart

```jsx
<LineChart data={getTrendData()}>
  <CartesianGrid strokeDasharray="3 3" />
  <XAxis dataKey="testNumber" />
  <YAxis domain={[200, 810]} ticks={[205, 300, 400, 500, 600, 700, 805]} />
  <Tooltip />
  <Legend />
  <Line 
    type="monotone" 
    dataKey="score" 
    stroke="#3b82f6" 
    strokeWidth={3}
    dot={{ fill: '#3b82f6', r: 6 }}
  />
</LineChart>
```

**Key Features**:
- Fixed Y-axis range: 200-810 (includes buffer beyond 205-805)
- Custom ticks for readability
- Monotone curve for smooth line
- Large dots for data points
- 3px stroke width for visibility

### Section Bar Charts

```jsx
<BarChart data={getSectionData()}>
  <CartesianGrid strokeDasharray="3 3" />
  <XAxis dataKey="section" />
  <YAxis domain={[55, 95]} ticks={[60, 70, 80, 90]} />
  <Tooltip />
  <Bar dataKey="score" fill="#3b82f6" radius={[8, 8, 0, 0]} />
</BarChart>
```

**Key Features**:
- Y-axis range: 55-95 (section scores are 60-90)
- Rounded top corners for modern look
- Section-specific colors for recent test chart
- Consistent color for average chart

## 🧪 Testing Scenarios

### Scenario 1: New User (No Tests)
**Expected**: Empty state with "Take Your First Test" button  
**Verify**: No errors, clean UI, proper navigation

### Scenario 2: Single Completed Test
**Expected**:
- Summary cards show correct values
- Trend chart shows single data point
- Section charts display scores
- History table shows 1 row

### Scenario 3: Multiple Tests
**Expected**:
- Trend line shows progression
- Average calculations are accurate
- Highest score is correctly identified
- Tests sorted by most recent first

### Scenario 4: Improving Performance
**Expected**:
- Upward trend line
- Latest scores higher than average
- Visual indication of improvement

### Scenario 5: Declining Performance
**Expected**:
- Downward trend line
- Latest scores lower than average
- Clear visualization of decline

## 🔍 Analytics Insights

### What Students Can Learn

1. **Overall Progress**: Is my score improving over time?
2. **Weak Sections**: Which section needs more practice?
3. **Consistency**: Am I scoring consistently or fluctuating?
4. **Peak Performance**: What's my best score and when did I achieve it?
5. **Section Balance**: Are my section scores balanced or uneven?

### Business Intelligence

The analytics dashboard provides:
- **Engagement Metrics**: Tests taken per user
- **Performance Tracking**: Score trends
- **Content Effectiveness**: Section-wise performance
- **User Retention**: Regular test-takers vs one-time users

## 🚀 Future Enhancements

### Phase 2 Features

1. **Percentile Rankings**
   - Compare to other users
   - Show percentile for total and section scores

2. **Question-Level Analytics**
   - Accuracy by question type (PS, CR, RC, etc.)
   - Time spent per question type
   - Difficulty level success rates

3. **Topic-Specific Insights**
   - Performance by topic_tag and sub_topic_tag
   - Identify specific weak areas (e.g., "Algebra", "Reading Comprehension")

4. **Time Analytics**
   - Average time per question
   - Pacing analysis
   - Time management insights

5. **Goal Setting**
   - Set target score
   - Track progress toward goal
   - Estimated tests needed to reach target

6. **Comparative Analytics**
   - First attempt vs latest attempt
   - Morning vs evening performance
   - Weekday vs weekend scores

7. **Export & Sharing**
   - Download performance report (PDF)
   - Share progress with tutors
   - Print-friendly views

### Advanced Visualizations

1. **Radar Chart**: Multi-dimensional performance view
2. **Heatmap**: Performance by day of week and time
3. **Histogram**: Score distribution
4. **Box Plot**: Score variance and outliers

## 📁 File Structure

```
/app/
├── app/
│   ├── analytics/
│   │   └── page.js          # Main analytics dashboard
│   ├── dashboard/
│   │   └── page.js          # Updated with analytics link
│   └── test-runner/
│       └── page.js          # Updated with analytics button
```

## 🎓 Usage Guide

### For Students

1. **Access Analytics**:
   - From Dashboard: Click "View Analytics" button
   - After Test: Click "View Analytics" on completion screen

2. **Interpret Charts**:
   - **Line trending up**: You're improving! 📈
   - **Line trending down**: Need more practice 📉
   - **Lowest bar in section chart**: Focus area for improvement

3. **Set Goals**:
   - Note your highest score
   - Aim to beat it consistently
   - Identify and work on weak sections

4. **Track Progress**:
   - Check analytics after each test
   - Compare recent vs average scores
   - Monitor section balance

### For Administrators

1. **Monitor Engagement**:
   - Track "Tests Taken" across users
   - Identify inactive users

2. **Content Quality**:
   - If all users score low in one section → Review questions
   - Consistent improvement → Content is working

3. **Platform Health**:
   - Check for completed tests with missing scores
   - Verify score calculations are accurate

## ✅ Verification Checklist

- [x] Recharts installed successfully
- [x] Analytics page created at `/analytics`
- [x] Empty state implemented
- [x] Summary cards display correct statistics
- [x] Performance trend line chart working
- [x] Section bar charts rendering
- [x] Test history table populated
- [x] Dashboard link added
- [x] Test complete screen updated
- [x] Responsive design implemented
- [x] Loading states handled
- [x] Error handling implemented

## 🎯 Summary

The Analytics Hub is now **fully operational** and provides:

✅ Visual performance tracking  
✅ Section-wise weakness identification  
✅ Historical test data  
✅ Progress trend analysis  
✅ Beautiful, responsive UI  
✅ Seamless navigation integration  

**Students can now track their GMAT journey and identify areas for improvement!**
