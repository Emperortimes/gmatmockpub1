'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { ChevronRight, Award, Calculator, Edit3, Eye, EyeOff, Flag, Check, Edit } from 'lucide-react'

function TestRunnerContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const sessionId = searchParams.get('sessionId')

  const [currentQuestion, setCurrentQuestion] = useState(null)
  const [stimulus, setStimulus] = useState(null)
  const [currentAnswer, setCurrentAnswer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [user, setUser] = useState(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [currentDifficulty, setCurrentDifficulty] = useState(3)
  const [testComplete, setTestComplete] = useState(false)
  const [scores, setScores] = useState(null)
  
  // Timer state
  const [timeRemaining, setTimeRemaining] = useState(2700) // 45:00 in seconds
  const [timerHidden, setTimerHidden] = useState(false)
  const [sessionStartTime, setSessionStartTime] = useState(null)
  const [currentSection, setCurrentSection] = useState('QUANT')

  // Review state
  const [reviewMode, setReviewMode] = useState(false)
  const [allQuestions, setAllQuestions] = useState([])
  const [questionStatus, setQuestionStatus] = useState({}) // { questionId: { answered: bool, bookmarked: bool, edited: bool, answer: value } }
  const [editCount, setEditCount] = useState(0)
  const MAX_EDITS = 3

  useEffect(() => {
    checkUserAndLoadQuestion()
  }, [])

  // Timer countdown effect
  useEffect(() => {
    if (loading || testComplete) return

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

  const checkUserAndLoadQuestion = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }
    setUser(user)
    await loadSessionInfo()
    await loadNextQuestion()
  }

  const loadSessionInfo = async () => {
    try {
      const { data: session, error } = await supabase
        .from('test_sessions')
        .select('start_time, current_section, snapshot_data')
        .eq('session_id', sessionId)
        .single()

      if (error) throw error

      setSessionStartTime(new Date(session.start_time))
      setCurrentSection(session.current_section || 'QUANT')
      
      // Calculate elapsed time and remaining time
      const startTime = new Date(session.start_time)
      const now = new Date()
      const elapsedSeconds = Math.floor((now - startTime) / 1000)
      const remaining = Math.max(0, 2700 - elapsedSeconds)
      setTimeRemaining(remaining)

      if (remaining === 0) {
        handleTimeExpired()
      }
    } catch (error) {
      console.error('Error loading session info:', error)
    }
  }

  const loadNextQuestion = async () => {
    setLoading(true)
    setCurrentAnswer(null)
    setStimulus(null)

    try {
      const response = await fetch(`/api/questions/next?sessionId=${sessionId}`)
      const data = await response.json()
      
      if (data.success && data.question) {
        setCurrentQuestion(data.question)
        setCurrentDifficulty(data.currentDifficulty)
        setCurrentQuestionIndex(prev => prev + 1)

        // Check if we have a saved answer for this question
        if (questionStatus[data.question.question_id]?.answer) {
          setCurrentAnswer(questionStatus[data.question.question_id].answer)
        }

        // Use stimulus data that came with the question (from JOIN)
        // API now returns 'stimulus' (singular) not 'stimuli'
        if (data.question.stimulus) {
          setStimulus(data.question.stimulus)
        } else if (data.question.stimulus_id) {
          // Fallback: Load separately if JOIN didn't work
          console.warn('Stimulus data not included in question response, loading separately...')
          await loadStimulus(data.question.stimulus_id)
        }
      } else {
        // No more questions - switch to review mode
        await loadAllQuestionsForReview()
        setReviewMode(true)
      }
    } catch (error) {
      console.error('Error loading question:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadAllQuestionsForReview = async () => {
    try {
      // Fetch all answers for this session
      const { data: answers, error } = await supabase
        .from('user_answers')
        .select('question_id, selected_options, is_bookmarked')
        .eq('session_id', sessionId)

      if (error) throw error

      // Fetch all questions with stimuli data using singular alias
      const questionIds = answers.map(a => a.question_id)
      const { data: questions, error: qError } = await supabase
        .from('questions')
        .select('*, stimulus:stimuli(*)')
        .in('question_id', questionIds)
        .eq('status', 'LIVE')

      if (qError) throw qError

      setAllQuestions(questions)

      // Build question status map
      const statusMap = {}
      answers.forEach((answer, index) => {
        statusMap[answer.question_id] = {
          answered: true,
          bookmarked: answer.is_bookmarked || false,
          edited: false,
          answer: answer.selected_options,
          questionNumber: index + 1,
        }
      })
      setQuestionStatus(statusMap)
    } catch (error) {
      console.error('Error loading questions for review:', error)
    }
  }

  const loadStimulus = async (stimulusId) => {
    try {
      const { data, error } = await supabase
        .from('stimuli')
        .select('*')
        .eq('stimulus_id', stimulusId)
        .single()

      if (error) throw error
      setStimulus(data)
    } catch (error) {
      console.error('Error loading stimulus:', error)
    }
  }

  const handleAnswerChange = (value) => {
    setCurrentAnswer(value)
  }

  const handleBookmarkToggle = async () => {
    if (!currentQuestion) return

    const newBookmarkState = !(questionStatus[currentQuestion.question_id]?.bookmarked || false)

    // Update local state
    setQuestionStatus(prev => ({
      ...prev,
      [currentQuestion.question_id]: {
        ...prev[currentQuestion.question_id],
        bookmarked: newBookmarkState,
      }
    }))

    // Update in database
    try {
      await supabase
        .from('user_answers')
        .update({ is_bookmarked: newBookmarkState })
        .eq('session_id', sessionId)
        .eq('question_id', currentQuestion.question_id)
    } catch (error) {
      console.error('Error updating bookmark:', error)
    }
  }

  const handleSubmitAnswer = async () => {
    if (!currentAnswer) {
      alert('Please select an answer before proceeding')
      return
    }

    setSubmitting(true)

    try {
      const response = await fetch('/api/answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.question_id,
          selectedOptions: currentAnswer,
        }),
      })

      const data = await response.json()
      
      if (data.success) {
        console.log(`Answer ${data.isCorrect ? 'Correct' : 'Incorrect'}! Next difficulty: ${data.nextDifficulty}`)
        
        // Update question status
        setQuestionStatus(prev => ({
          ...prev,
          [currentQuestion.question_id]: {
            ...prev[currentQuestion.question_id],
            answered: true,
            answer: currentAnswer,
            bookmarked: prev[currentQuestion.question_id]?.bookmarked || false,
            edited: false,
          }
        }))

        // Load next question
        await loadNextQuestion()
      }
    } catch (error) {
      console.error('Error submitting answer:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateAnswer = async () => {
    if (!currentAnswer) {
      alert('Please select an answer')
      return
    }

    if (editCount >= MAX_EDITS) {
      alert('You have used all 3 allowed edits for this section.')
      return
    }

    setSubmitting(true)

    try {
      // Update the answer in database
      const response = await fetch('/api/answers/update', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.question_id,
          selectedOptions: currentAnswer,
        }),
      })

      const data = await response.json()
      
      if (data.success) {
        // Increment edit count
        setEditCount(prev => prev + 1)

        // Update question status
        setQuestionStatus(prev => ({
          ...prev,
          [currentQuestion.question_id]: {
            ...prev[currentQuestion.question_id],
            answer: currentAnswer,
            edited: true,
          }
        }))

        alert('Answer updated successfully!')
        setReviewMode(true)
        setCurrentQuestion(null)
      }
    } catch (error) {
      console.error('Error updating answer:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const handleQuestionClick = async (question) => {
    setLoading(true)
    setCurrentQuestion(question)
    setCurrentAnswer(questionStatus[question.question_id]?.answer || null)
    
    // Use stimulus data if it came with the question (from JOIN)
    // API now returns 'stimulus' (singular)
    if (question.stimulus) {
      setStimulus(question.stimulus)
    } else if (question.stimulus_id) {
      // Fallback: Load separately if not included
      console.warn('Stimulus data not in question object, loading separately...')
      await loadStimulus(question.stimulus_id)
    } else {
      setStimulus(null)
    }
    
    setReviewMode(false)
    setLoading(false)
  }

  const handleBackToReview = () => {
    setReviewMode(true)
    setCurrentQuestion(null)
    setStimulus(null)
  }

  const handleTimeExpired = async () => {
    alert('Time expired! The test will now be submitted.')
    await finishTest()
  }

  const finishTest = async () => {
    try {
      const response = await fetch('/api/finish-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })

      const data = await response.json()
      
      if (data.success) {
        setScores(data.scores)
        setTestComplete(true)
      }
    } catch (error) {
      console.error('Error finishing test:', error)
    }
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const getSectionName = (section) => {
    const names = {
      QUANT: 'Quantitative Reasoning',
      VERBAL: 'Verbal Reasoning',
      DI: 'Data Insights',
    }
    return names[section] || section
  }

  if (loading && !currentQuestion && !reviewMode) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Loading test...</div>
      </div>
    )
  }

  // Helper functions for safe calculations
  const safeScore = (score) => {
    if (score === null || score === undefined || isNaN(score)) return 0
    return score
  }

  const safePercentage = (score, total) => {
    if (!total || total === 0) return 0
    if (!score || isNaN(score)) return 0
    return Math.round((score / total) * 100)
  }

  // Test Complete Screen
  if (testComplete && scores) {
    // Filter out sections that weren't taken (0 questions answered)
    const takenSections = []
    
    if (scores.quant.answersProvided > 0) {
      takenSections.push({
        name: 'Quantitative',
        data: scores.quant,
        color: 'text-blue-600',
      })
    }
    
    if (scores.verbal.answersProvided > 0) {
      takenSections.push({
        name: 'Verbal',
        data: scores.verbal,
        color: 'text-green-600',
      })
    }
    
    if (scores.dataInsights.answersProvided > 0) {
      takenSections.push({
        name: 'Data Insights',
        data: scores.dataInsights,
        color: 'text-purple-600',
      })
    }

    const totalAnswered = safeScore(scores.quant.answersProvided) + 
                         safeScore(scores.verbal.answersProvided) + 
                         safeScore(scores.dataInsights.answersProvided)

    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6 flex items-center justify-center">
        <Card className="max-w-3xl w-full">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <Award className="w-16 h-16 text-yellow-500" />
            </div>
            <CardTitle className="text-3xl">Test Complete!</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Total Score */}
            <div className="text-center py-6 bg-gradient-to-r from-blue-500 to-indigo-600 text-white rounded-lg">
              <div className="text-sm uppercase tracking-wide mb-2">Total Score</div>
              <div className="text-6xl font-bold">{safeScore(scores.total)}</div>
              <div className="text-sm mt-2 opacity-90">Range: 205-805</div>
            </div>

            {/* Section Scores - Only show taken sections */}
            {takenSections.length > 0 && (
              <div className={`grid grid-cols-1 md:grid-cols-${Math.min(takenSections.length, 3)} gap-4`}>
                {takenSections.map((section) => (
                  <Card key={section.name}>
                    <CardHeader>
                      <CardTitle className="text-lg text-center">{section.name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className={`text-4xl font-bold text-center ${section.color}`}>
                        {safeScore(section.data.scaledScore)}
                      </div>
                      <div className="text-sm text-center text-muted-foreground mt-2">
                        {safeScore(section.data.basePoints)} raw points
                      </div>
                      <div className="text-xs text-center text-muted-foreground mt-1">
                        {section.data.answersProvided} questions answered
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* Score Details */}
            <Card className="bg-gray-50">
              <CardHeader>
                <CardTitle className="text-sm">Score Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Total Questions Answered:</span>
                  <span className="font-semibold">{totalAnswered}</span>
                </div>
                <div className="flex justify-between">
                  <span>Edits Used:</span>
                  <span className="font-semibold">{editCount} / {MAX_EDITS}</span>
                </div>
                
                {/* Individual section breakdown - only for taken sections */}
                {takenSections.length > 0 && (
                  <>
                    <div className="border-t pt-2 mt-2"></div>
                    {takenSections.map((section) => (
                      <div key={section.name} className="flex justify-between text-xs">
                        <span>{section.name}: {safeScore(section.data.basePoints)} base | {safeScore(section.data.unansweredPenalty)} penalty</span>
                        <span className="font-semibold">= {safeScore(section.data.rawPoints)} raw</span>
                      </div>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>

            {/* No sections completed warning */}
            {takenSections.length === 0 && (
              <Card className="bg-yellow-50 border-yellow-200">
                <CardContent className="pt-6">
                  <p className="text-sm text-yellow-800 text-center">
                    No questions were answered in any section. The displayed score is the minimum possible.
                  </p>
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Button onClick={() => router.push('/analytics')} variant="outline" size="lg">
                View Analytics
              </Button>
              <Button onClick={() => router.push('/dashboard')} size="lg">
                Back to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Review Grid Screen
  if (reviewMode) {
    const answeredCount = Object.values(questionStatus).filter(s => s.answered).length
    const bookmarkedCount = Object.values(questionStatus).filter(s => s.bookmarked).length

    return (
      <div className="min-h-screen bg-gray-100 flex flex-col">
        {/* Exam Header */}
        <div className="bg-gray-800 text-white px-6 py-4 flex items-center justify-between fixed top-0 left-0 right-0 z-50 shadow-lg">
          <div className="flex-1">
            <div className="text-sm font-medium">Section: {getSectionName(currentSection)}</div>
          </div>
          <div className="flex-1 text-center">
            <div className="text-sm font-medium">Review Your Answers</div>
          </div>
          <div className="flex-1 flex items-center justify-end gap-6">
            <div className="flex items-center gap-2">
              {!timerHidden && (
                <div className={`text-lg font-mono font-bold ${timeRemaining < 300 ? 'text-red-400' : ''}`}>
                  {formatTime(timeRemaining)}
                </div>
              )}
              <button
                onClick={() => setTimerHidden(!timerHidden)}
                className="text-xs text-gray-300 hover:text-white underline"
              >
                {timerHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Review Grid Content */}
        <div className="flex-1 mt-16 overflow-y-auto bg-gray-50 p-8">
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Summary Stats */}
            <Card>
              <CardHeader>
                <CardTitle>Section Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <div className="text-3xl font-bold text-blue-600">{answeredCount}</div>
                    <div className="text-sm text-muted-foreground">Answered</div>
                  </div>
                  <div>
                    <div className="text-3xl font-bold text-yellow-600">{bookmarkedCount}</div>
                    <div className="text-sm text-muted-foreground">Bookmarked</div>
                  </div>
                  <div>
                    <div className="text-3xl font-bold text-green-600">{MAX_EDITS - editCount}</div>
                    <div className="text-sm text-muted-foreground">Edits Remaining</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Question Grid */}
            <Card>
              <CardHeader>
                <CardTitle>Questions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-5 md:grid-cols-8 gap-3">
                  {allQuestions.map((question, index) => {
                    const status = questionStatus[question.question_id]
                    return (
                      <button
                        key={question.question_id}
                        onClick={() => handleQuestionClick(question)}
                        className="relative aspect-square rounded-lg border-2 hover:border-blue-500 transition-all flex items-center justify-center"
                        style={{
                          borderColor: status?.bookmarked ? '#f59e0b' : '#d1d5db',
                          backgroundColor: status?.answered ? '#f0fdf4' : '#ffffff',
                        }}
                      >
                        <span className="text-lg font-semibold">{index + 1}</span>
                        {status?.bookmarked && (
                          <Flag className="w-3 h-3 text-yellow-600 absolute top-1 right-1" fill="currentColor" />
                        )}
                        {status?.edited && (
                          <Badge className="absolute -top-2 -right-2 bg-blue-600 text-white text-xs px-1">
                            E
                          </Badge>
                        )}
                      </button>
                    )
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Legend */}
            <Card className="bg-blue-50">
              <CardContent className="pt-6">
                <div className="flex flex-wrap gap-6 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded border-2 border-gray-300 bg-white"></div>
                    <span>Not Answered</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded border-2 border-gray-300 bg-green-50"></div>
                    <span>Answered</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Flag className="w-5 h-5 text-yellow-600" fill="currentColor" />
                    <span>Bookmarked</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-blue-600 text-white text-xs">E</Badge>
                    <span>Edited</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* End Section Button */}
            <div className="flex justify-center pt-4">
              <Button 
                onClick={finishTest}
                size="lg"
                className="px-12 bg-green-600 hover:bg-green-700"
              >
                <Check className="w-5 h-5 mr-2" />
                End Section & View Results
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Determine if we need split-screen layout
  const isSplitScreen = !!stimulus

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {/* Exam Header - Fixed Top */}
      <div className="bg-gray-800 text-white px-6 py-4 flex items-center justify-between fixed top-0 left-0 right-0 z-50 shadow-lg">
        {/* Left: Section Name */}
        <div className="flex-1">
          <div className="text-sm font-medium">Section: {getSectionName(currentSection)}</div>
        </div>

        {/* Center: Question Counter */}
        <div className="flex-1 text-center">
          <div className="text-sm font-medium">Question {currentQuestionIndex}</div>
        </div>

        {/* Right: Timer & Tools */}
        <div className="flex-1 flex items-center justify-end gap-6">
          {/* Timer */}
          <div className="flex items-center gap-2">
            {!timerHidden && (
              <div className={`text-lg font-mono font-bold ${timeRemaining < 300 ? 'text-red-400' : ''}`}>
                {formatTime(timeRemaining)}
              </div>
            )}
            <button
              onClick={() => setTimerHidden(!timerHidden)}
              className="text-xs text-gray-300 hover:text-white underline"
            >
              {timerHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          </div>

          {/* Bookmark */}
          <button
            onClick={handleBookmarkToggle}
            className={`p-2 hover:bg-gray-700 rounded-lg transition-colors ${
              questionStatus[currentQuestion?.question_id]?.bookmarked ? 'text-yellow-400' : ''
            }`}
            title="Bookmark for review"
          >
            <Flag className="w-5 h-5" fill={questionStatus[currentQuestion?.question_id]?.bookmarked ? 'currentColor' : 'none'} />
          </button>

          {/* Tools */}
          <div className="flex items-center gap-4">
            <button className="p-2 hover:bg-gray-700 rounded-lg transition-colors" title="Whiteboard">
              <Edit3 className="w-5 h-5" />
            </button>
            {currentSection === 'DI' && (
              <button className="p-2 hover:bg-gray-700 rounded-lg transition-colors" title="Calculator">
                <Calculator className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Review Button (only if in regular mode, not review mode) */}
          {!reviewMode && allQuestions.length > 0 && (
            <Button 
              onClick={handleBackToReview}
              variant="outline"
              size="sm"
              className="bg-white text-gray-800 hover:bg-gray-100"
            >
              Review
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Area - Below Fixed Header */}
      <div className="flex-1 mt-16 overflow-hidden">
        {isSplitScreen ? (
          <SplitScreenLayout
            stimulus={stimulus}
            question={currentQuestion}
            currentAnswer={currentAnswer}
            onAnswerChange={handleAnswerChange}
            onSubmit={reviewMode ? handleUpdateAnswer : handleSubmitAnswer}
            submitting={submitting}
            isReviewMode={!reviewMode && questionStatus[currentQuestion?.question_id]?.answered}
            editsRemaining={MAX_EDITS - editCount}
          />
        ) : (
          <SingleColumnLayout
            question={currentQuestion}
            currentAnswer={currentAnswer}
            onAnswerChange={handleAnswerChange}
            onSubmit={reviewMode ? handleUpdateAnswer : handleSubmitAnswer}
            submitting={submitting}
            isReviewMode={!reviewMode && questionStatus[currentQuestion?.question_id]?.answered}
            editsRemaining={MAX_EDITS - editCount}
          />
        )}
      </div>
    </div>
  )
}

// Split-Screen Layout Component
function SplitScreenLayout({ stimulus, question, currentAnswer, onAnswerChange, onSubmit, submitting, isReviewMode, editsRemaining }) {
  return (
    <div className="h-full flex">
      {/* Left Pane - Stimulus */}
      <div className="w-1/2 bg-white border-r-2 border-gray-300 overflow-y-auto p-8">
        {stimulus?.type === 'MSR_TABS' ? (
          <MSRTabsWidget content={stimulus.content_json} />
        ) : stimulus?.type === 'PASSAGE' ? (
          <PassageWidget content={stimulus.content_json} />
        ) : (
          <div className="prose max-w-none">
            <p>Stimulus content not available</p>
          </div>
        )}
      </div>

      {/* Right Pane - Question */}
      <div className="w-1/2 bg-gray-50 overflow-y-auto p-8">
        <QuestionContent
          question={question}
          currentAnswer={currentAnswer}
          onAnswerChange={onAnswerChange}
          onSubmit={onSubmit}
          submitting={submitting}
          isReviewMode={isReviewMode}
          editsRemaining={editsRemaining}
        />
      </div>
    </div>
  )
}

// Single Column Layout Component
function SingleColumnLayout({ question, currentAnswer, onAnswerChange, onSubmit, submitting, isReviewMode, editsRemaining }) {
  return (
    <div className="h-full overflow-y-auto bg-gray-50">
      <div className="max-w-4xl mx-auto p-8">
        <QuestionContent
          question={question}
          currentAnswer={currentAnswer}
          onAnswerChange={onAnswerChange}
          onSubmit={onSubmit}
          submitting={submitting}
          isReviewMode={isReviewMode}
          editsRemaining={editsRemaining}
        />
      </div>
    </div>
  )
}

// Question Content Component
function QuestionContent({ question, currentAnswer, onAnswerChange, onSubmit, submitting, isReviewMode, editsRemaining }) {
  const canEdit = editsRemaining > 0

  return (
    <div className="space-y-6">
      {/* Question Text */}
      <div className="bg-white rounded-lg p-6 shadow-sm">
        <div 
          className="prose max-w-none"
          dangerouslySetInnerHTML={{ __html: question.content_html }}
        />
      </div>

      {/* Answer Options */}
      <div className="bg-white rounded-lg p-6 shadow-sm">
        {question.rendering_type === 'MCQ_STANDARD' && (
          <MCQWidget
            options={question.options_data}
            value={currentAnswer}
            onChange={onAnswerChange}
            disabled={isReviewMode && !canEdit}
          />
        )}

        {question.rendering_type === 'TABLE_SORT_WIDGET' && (
          <TableAnalysisWidget
            config={question.options_data}
            value={currentAnswer}
            onChange={onAnswerChange}
            disabled={isReviewMode && !canEdit}
          />
        )}
      </div>

      {/* Edit Counter & Warning */}
      {isReviewMode && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Edit className="w-5 h-5 text-blue-600" />
              <span className="text-sm font-medium">Edits Remaining: {editsRemaining} / 3</span>
            </div>
            {!canEdit && (
              <Badge variant="destructive">No edits left</Badge>
            )}
          </div>
        </div>
      )}

      {/* Submit/Update Button */}
      <div className="flex justify-end">
        <Button 
          onClick={onSubmit}
          disabled={!currentAnswer || submitting || (isReviewMode && !canEdit)}
          size="lg"
          className="px-8"
        >
          {submitting ? 'Submitting...' : isReviewMode ? 'Update Answer' : 'Submit & Next'}
          <ChevronRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  )
}

// MSR Tabs Widget Component
function MSRTabsWidget({ content }) {
  if (!Array.isArray(content)) return null

  return (
    <Tabs defaultValue="0" className="w-full">
      <TabsList className="grid w-full" style={{ gridTemplateColumns: `repeat(${content.length}, 1fr)` }}>
        {content.map((tab, index) => (
          <TabsTrigger key={index} value={String(index)}>
            {tab.tab_title}
          </TabsTrigger>
        ))}
      </TabsList>
      {content.map((tab, index) => (
        <TabsContent key={index} value={String(index)} className="mt-4">
          <div className="prose max-w-none">
            <div dangerouslySetInnerHTML={{ __html: tab.body }} />
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}

// Passage Widget Component
function PassageWidget({ content }) {
  // Handle different content structures with fallbacks
  
  // Case 1: content is a complete object with content_json
  if (content?.content_json) {
    const contentJson = content.content_json
    
    return (
      <div className="prose max-w-none">
        {/* Render title if present */}
        {contentJson.title && (
          <h3 className="text-xl font-bold mb-4">{contentJson.title}</h3>
        )}
        
        {/* Render body content */}
        {contentJson.body ? (
          <div dangerouslySetInnerHTML={{ __html: contentJson.body }} />
        ) : contentJson.text ? (
          <div dangerouslySetInnerHTML={{ __html: contentJson.text }} />
        ) : (
          <p className="text-gray-500">Passage content structure not recognized</p>
        )}
      </div>
    )
  }
  
  // Case 2: content is the content_json directly
  if (content?.body) {
    return (
      <div className="prose max-w-none">
        {content.title && (
          <h3 className="text-xl font-bold mb-4">{content.title}</h3>
        )}
        <div dangerouslySetInnerHTML={{ __html: content.body }} />
      </div>
    )
  }
  
  // Case 3: content has text property
  if (content?.text) {
    return (
      <div className="prose max-w-none">
        {content.title && (
          <h3 className="text-xl font-bold mb-4">{content.title}</h3>
        )}
        <div dangerouslySetInnerHTML={{ __html: content.text }} />
      </div>
    )
  }
  
  // Case 4: content is a string (HTML)
  if (typeof content === 'string') {
    return (
      <div className="prose max-w-none">
        <div dangerouslySetInnerHTML={{ __html: content }} />
      </div>
    )
  }
  
  // Fallback: No valid content structure
  return (
    <div className="prose max-w-none">
      <p className="text-gray-500">Passage content not available</p>
      <pre className="text-xs bg-gray-100 p-2 mt-2">
        {JSON.stringify(content, null, 2)}
      </pre>
    </div>
  )
}

// MCQ Standard Widget Component
function MCQWidget({ options, value, onChange, disabled }) {
  return (
    <RadioGroup value={value} onValueChange={onChange} disabled={disabled}>
      <div className="space-y-3">
        {options.map((option, index) => (
          <div key={index} className={`flex items-center space-x-3 p-4 rounded-lg border-2 border-gray-200 transition-all ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 hover:border-blue-300'}`}>
            <RadioGroupItem value={String(index)} id={`option-${index}`} disabled={disabled} />
            <Label htmlFor={`option-${index}`} className={`flex-1 font-medium ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
              {option}
            </Label>
          </div>
        ))}
      </div>
    </RadioGroup>
  )
}

// Table Analysis Widget Component (same as before, add disabled prop)
function TableAnalysisWidget({ config, value, onChange, disabled }) {
  const [sortedRows, setSortedRows] = useState(config.rows)
  const [sortColumn, setSortColumn] = useState(null)
  const [sortDirection, setSortDirection] = useState('asc')
  const [matrixAnswers, setMatrixAnswers] = useState(value ? JSON.parse(value) : {})

  const handleSort = (columnIndex) => {
    if (disabled) return
    const direction = sortColumn === columnIndex && sortDirection === 'asc' ? 'desc' : 'asc'
    setSortColumn(columnIndex)
    setSortDirection(direction)

    const sorted = [...config.rows].sort((a, b) => {
      const aVal = a.data[columnIndex]
      const bVal = b.data[columnIndex]

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return direction === 'asc' ? aVal - bVal : bVal - aVal
      }

      return direction === 'asc'
        ? String(aVal).localeCompare(String(bVal))
        : String(bVal).localeCompare(String(aVal))
    })

    setSortedRows(sorted)
  }

  const handleMatrixChange = (rowKey, optionValue) => {
    if (disabled) return
    const newAnswers = { ...matrixAnswers, [rowKey]: optionValue }
    setMatrixAnswers(newAnswers)
    onChange(JSON.stringify(newAnswers))
  }

  return (
    <div className="space-y-6">
      {/* Sortable Table */}
      <div className="border rounded-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-100">
            <tr>
              {config.config.columns.map((col, index) => (
                <th
                  key={index}
                  className={`px-4 py-3 text-left text-sm font-semibold text-gray-900 ${col.sortable && !disabled ? 'cursor-pointer hover:bg-gray-200' : ''}`}
                  onClick={() => col.sortable && handleSort(index)}
                >
                  <div className="flex items-center gap-2">
                    {col.label}
                    {col.sortable && sortColumn === index && (
                      <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {sortedRows.map((row) => (
              <tr key={row.id} className="hover:bg-gray-50">
                {row.data.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-4 py-3 text-sm">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Matrix Questions */}
      <div className="space-y-4">
        <h4 className="font-semibold text-sm">Based on the table above, select Yes or No:</h4>
        {['row_1', 'row_2', 'row_3'].map((rowKey, index) => (
          <div key={rowKey} className={`flex items-center justify-between p-4 border-2 rounded-lg border-gray-200 ${disabled ? 'opacity-50' : ''}`}>
            <span className="text-sm font-medium">Statement {index + 1}</span>
            <RadioGroup
              value={matrixAnswers[rowKey] || ''}
              onValueChange={(val) => handleMatrixChange(rowKey, val)}
              className="flex gap-4"
              disabled={disabled}
            >
              {config.matrix_options.map((option) => (
                <div key={option} className="flex items-center space-x-2">
                  <RadioGroupItem value={option} id={`${rowKey}-${option}`} disabled={disabled} />
                  <Label htmlFor={`${rowKey}-${option}`} className={disabled ? 'cursor-not-allowed' : ''}>{option}</Label>
                </div>
              ))}
            </RadioGroup>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function TestRunner() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Loading...</div>
      </div>
    }>
      <TestRunnerContent />
    </Suspense>
  )
}
