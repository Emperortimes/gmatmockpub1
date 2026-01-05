import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { selectNextQuestion, calculateSectionScore, calculateTotalScore } from '@/lib/utils/scoringEngine'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseAnonKey)

// ============================================================================
// CONSTANTS
// ============================================================================

const SECTION_CONFIG = {
  QUANT: { maxQuestions: 21, displayName: 'Quantitative Reasoning' },
  VERBAL: { maxQuestions: 23, displayName: 'Verbal Reasoning' },
  DI: { maxQuestions: 20, displayName: 'Data Insights' },
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// Helper function to ensure user exists in custom users table
async function ensureUserExists(userId, userEmail = null) {
  try {
    // Check if user exists in custom users table
    const { data: existingUser } = await supabase
      .from('users')
      .select('user_id')
      .eq('user_id', userId)
      .single()

    if (existingUser) {
      return true
    }

    // Create user record with basic info
    const { error } = await supabase
      .from('users')
      .insert({
        user_id: userId,
        email: userEmail || `user_${userId}@example.com`,
        password_hash: 'managed_by_supabase_auth',
        role: 'STUDENT',
      })

    if (error) {
      console.error('Error creating user record:', error)
      return false
    }

    return true
  } catch (error) {
    console.error('Error ensuring user exists:', error)
    return false
  }
}

// Helper to get snapshot data from session
async function getSessionSnapshot(sessionId) {
  const { data: session, error } = await supabase
    .from('test_sessions')
    .select('snapshot_data, current_section, test_mode, selected_section')
    .eq('session_id', sessionId)
    .single()

  if (error) throw error

  return {
    snapshot: session.snapshot_data || {},
    currentSection: session.current_section,
    testMode: session.test_mode,
    selectedSection: session.selected_section,
  }
}

// Helper to update session snapshot
async function updateSessionSnapshot(sessionId, snapshotData) {
  const { error } = await supabase
    .from('test_sessions')
    .update({ snapshot_data: snapshotData })
    .eq('session_id', sessionId)

  if (error) throw error
}

// Helper to get max questions for a section
function getMaxQuestions(section) {
  return SECTION_CONFIG[section]?.maxQuestions || 21
}

// ============================================================================
// API ENDPOINTS
// ============================================================================

// POST /api/sessions - Create a new test session
async function createSession(request) {
  try {
    const body = await request.json()
    let { userId, userEmail, testId, mode, section } = body

    // Validate mode and section
    const testMode = mode || 'SECTIONAL'
    let selectedSection = section || 'QUANT'

    // Validate section
    if (!SECTION_CONFIG[selectedSection]) {
      return NextResponse.json(
        { success: false, error: `Invalid section: ${selectedSection}` },
        { status: 400 }
      )
    }

    // Ensure user exists in custom users table
    await ensureUserExists(userId, userEmail)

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

    // Get max questions for the selected section
    const maxQuestions = getMaxQuestions(selectedSection)

    // Initialize snapshot with starting difficulty level (3) and section info
    const initialSnapshot = {
      current_difficulty: 3, // Start at Level 3
      question_count: 0,
      answered_question_ids: [],
      max_questions: maxQuestions,
      section_config: SECTION_CONFIG[selectedSection],
    }

    // Create session with mode and section information
    const { data, error } = await supabase
      .from('test_sessions')
      .insert({
        user_id: userId,
        test_id: testId,
        current_section: selectedSection,
        status: 'IN_PROGRESS',
        test_mode: testMode,
        selected_section: selectedSection,
        selected_section_order: testMode === 'SECTIONAL' ? selectedSection : 'QUANT-VERBAL-DI',
        snapshot_data: initialSnapshot,
      })
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({
      success: true,
      sessionId: data.session_id,
      section: selectedSection,
      maxQuestions: maxQuestions,
      mode: testMode,
    })
  } catch (error) {
    console.error('Error creating session:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}


// GET /api/questions/next - Fetch NEXT question (Updated with Section Filtering)
async function getNextQuestion(request) {
  try {
    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('sessionId')

    if (!sessionId) {
      return NextResponse.json({ success: false, error: 'Session ID missing' }, { status: 400 })
    }

    // 1. Robust Session Fetch with additional fields
    const { data: session, error: sessionError } = await supabase
      .from('test_sessions')
      .select('snapshot_data, current_section, test_mode, selected_section')
      .eq('session_id', sessionId)
      .maybeSingle()

    if (sessionError || !session) {
      console.error("Session not found or error:", sessionError);
      return NextResponse.json({ success: false, error: 'Session not found' }, { status: 404 })
    }

    // 2. Safe Defaults
    const snapshot = session.snapshot_data || {};
    const currentDifficulty = snapshot.current_difficulty || 3;
    const answeredIds = snapshot.answered_question_ids || [];
    const questionCount = snapshot.question_count || 0;
    
    // Use selected_section for filtering (for SECTIONAL mode)
    const targetSection = session.selected_section || session.current_section || 'QUANT';
    const testMode = session.test_mode || 'SECTIONAL';
    const maxQuestions = snapshot.max_questions || getMaxQuestions(targetSection);

    console.log(`Fetching: Mode=${testMode} | Section=${targetSection} | Level=${currentDifficulty} | Progress=${questionCount}/${maxQuestions}`);

    // 3. Check if section is complete
    if (questionCount >= maxQuestions) {
      return NextResponse.json({
        success: false,
        error: 'Section complete',
        sectionComplete: true,
        questionCount,
        maxQuestions,
      }, { status: 200 })
    }

    // 4. Fetch Question with Section Filtering and Fallback
    // Main Attempt: Get specific difficulty for the selected section
    // Include stimuli join with singular alias 'stimulus'
    let { data: questions, error } = await supabase
      .from('questions')
      .select('*, stimulus:stimuli(*)')
      .eq('status', 'LIVE')
      .eq('section', targetSection) // Filter by selected section
      .eq('difficulty_level', currentDifficulty)
      .not('question_id', 'in', `(${answeredIds.join(',') || '00000000-0000-0000-0000-000000000000'})`)
      .limit(1)

    // Fallback: If no question found at this level, try ANY level in the same section
    if (!questions || questions.length === 0) {
      console.warn(`Pool exhausted at level ${currentDifficulty}. Trying fallback for section ${targetSection}.`);
      const { data: fallback } = await supabase
        .from('questions')
        .select('*, stimulus:stimuli(*)')
        .eq('status', 'LIVE')
        .eq('section', targetSection) // Still filter by section
        .not('question_id', 'in', `(${answeredIds.join(',') || '00000000-0000-0000-0000-000000000000'})`)
        .limit(1);
      
      questions = fallback;
    }

    if (!questions || questions.length === 0) {
       return NextResponse.json({ 
         success: false, 
         error: `No more questions available for section ${targetSection}.`,
         sectionComplete: true,
       }, { status: 404 })
    }

    // Check if stimulus_id exists but stimulus data is missing
    const question = questions[0]
    
    // Parse content_json if it's a string
    if (question.stimulus && typeof question.stimulus.content_json === 'string') {
      try {
        question.stimulus.content_json = JSON.parse(question.stimulus.content_json)
      } catch (e) {
        console.error('Error parsing stimulus content_json:', e)
      }
    }
    
    if (question.stimulus_id && !question.stimulus) {
      console.error(`Question ${question.question_id} has stimulus_id ${question.stimulus_id} but stimulus data is missing`)
    }

    return NextResponse.json({
      success: true,
      question: question,
      currentDifficulty,
      progress: {
        current: questionCount + 1,
        total: maxQuestions,
        section: targetSection,
      },
    })

  } catch (error) {
    console.error('Error fetching next question:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

// POST /api/answers - Submit an answer with adaptive logic
async function submitAnswer(request) {
  try {
    const body = await request.json()
    const { sessionId, questionId, selectedOptions } = body

    // Parse the selected options if it's a string
    let parsedOptions = selectedOptions
    if (typeof selectedOptions === 'string') {
      try {
        parsedOptions = JSON.parse(selectedOptions)
      } catch (e) {
        parsedOptions = selectedOptions
      }
    }

    // Get the question to check answer
    const { data: question, error: questionError } = await supabase
      .from('questions')
      .select('answer_key, difficulty_level, section')
      .eq('question_id', questionId)
      .single()

    if (questionError) throw questionError

    // Check correctness
    const isCorrect = JSON.stringify(parsedOptions) === JSON.stringify(question.answer_key)

    // Get current session snapshot
    const { snapshot, selectedSection } = await getSessionSnapshot(sessionId)
    const currentDifficulty = snapshot.current_difficulty || 3
    const answeredIds = snapshot.answered_question_ids || []
    const questionCount = snapshot.question_count || 0
    const maxQuestions = snapshot.max_questions || getMaxQuestions(selectedSection || question.section)

    // Calculate NEXT difficulty level using scoring engine
    const nextDifficulty = selectNextQuestion(currentDifficulty, isCorrect, answeredIds)

    // Check if section is complete
    const isComplete = (questionCount + 1) >= maxQuestions

    // Update snapshot with new difficulty and answered question
    const updatedSnapshot = {
      ...snapshot,
      current_difficulty: nextDifficulty,
      question_count: questionCount + 1,
      answered_question_ids: [...answeredIds, questionId],
      is_complete: isComplete,
    }

    await updateSessionSnapshot(sessionId, updatedSnapshot)

    // Insert the answer
    const { data, error } = await supabase
      .from('user_answers')
      .insert({
        session_id: sessionId,
        question_id: questionId,
        selected_options: parsedOptions,
        is_correct: isCorrect,
        difficulty_at_attempt: question.difficulty_level,
        points_awarded: isCorrect ? question.difficulty_level : 0,
        time_spent_ms: 0,
      })
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({
      success: true,
      isCorrect,
      nextDifficulty,
      currentDifficulty,
      progress: {
        current: questionCount + 1,
        total: maxQuestions,
        isComplete,
      },
    })
  } catch (error) {
    console.error('Error submitting answer:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

// POST /api/finish-test - Calculate final scores when test is complete
async function finishTest(request) {
  try {
    const body = await request.json()
    const { sessionId } = body

    // Get session info to check mode
    const { data: session, error: sessionFetchError } = await supabase
      .from('test_sessions')
      .select('test_mode, selected_section')
      .eq('session_id', sessionId)
      .single()

    if (sessionFetchError) throw sessionFetchError

    // Get all answers for this session
    const { data: answers, error: answersError } = await supabase
      .from('user_answers')
      .select('difficulty_at_attempt, is_correct, question_id')
      .eq('session_id', sessionId)

    if (answersError) throw answersError

    // Get questions to determine sections
    const questionIds = answers.map(a => a.question_id)
    const { data: questions, error: questionsError } = await supabase
      .from('questions')
      .select('question_id, section')
      .in('question_id', questionIds)

    if (questionsError) throw questionsError

    // Group answers by section
    const answersBySection = {
      QUANT: [],
      VERBAL: [],
      DI: [],
    }

    answers.forEach(answer => {
      const question = questions.find(q => q.question_id === answer.question_id)
      if (question) {
        answersBySection[question.section].push({
          difficultyLevel: answer.difficulty_at_attempt,
          isCorrect: answer.is_correct,
        })
      }
    })

    // Helper to create empty section result
    const emptyResult = {
      scaledScore: 0,
      rawPoints: 0,
      basePoints: 0,
      unansweredPenalty: 0,
      answersProvided: 0,
      requiredQuestions: 0,
    }

    // Calculate section scores using scoring engine
    // For sectional mode, only calculate the selected section
    let quantResult, verbalResult, diResult, totalScore;

    if (session.test_mode === 'SECTIONAL') {
      const selectedSection = session.selected_section;
      const sectionAnswers = answersBySection[selectedSection];
      const maxQuestions = getMaxQuestions(selectedSection);
      
      const result = calculateSectionScore(sectionAnswers, { 
        requiredQuestions: maxQuestions, 
        penaltyPerMissing: 3 
      });

      // Assign the result to the appropriate section, others get empty results
      if (selectedSection === 'QUANT') {
        quantResult = result;
        verbalResult = emptyResult;
        diResult = emptyResult;
      } else if (selectedSection === 'VERBAL') {
        quantResult = emptyResult;
        verbalResult = result;
        diResult = emptyResult;
      } else if (selectedSection === 'DI') {
        quantResult = emptyResult;
        verbalResult = emptyResult;
        diResult = result;
      }

      // For sectional, total score is based only on the taken section
      // Map section score (60-90) to total score range (205-805)
      const sectionScore = result.scaledScore || 60
      totalScore = Math.round(205 + ((sectionScore - 60) / 30) * 600)
    } else {
      // Full mock - calculate all sections
      quantResult = calculateSectionScore(answersBySection.QUANT, { requiredQuestions: 21, penaltyPerMissing: 3 });
      verbalResult = calculateSectionScore(answersBySection.VERBAL, { requiredQuestions: 23, penaltyPerMissing: 3 });
      diResult = calculateSectionScore(answersBySection.DI, { requiredQuestions: 20, penaltyPerMissing: 3 });
      
      totalScore = calculateTotalScore(
        quantResult.scaledScore,
        verbalResult.scaledScore,
        diResult.scaledScore
      );
    }

    // Update session with scores
    const { error: updateError } = await supabase
      .from('test_sessions')
      .update({
        score_quant: quantResult.scaledScore,
        score_verbal: verbalResult.scaledScore,
        score_di: diResult.scaledScore,
        total_score: totalScore,
        status: 'COMPLETED',
        end_time: new Date().toISOString(),
      })
      .eq('session_id', sessionId)

    if (updateError) throw updateError

    return NextResponse.json({
      success: true,
      mode: session.test_mode,
      selectedSection: session.selected_section,
      scores: {
        quant: quantResult,
        verbal: verbalResult,
        dataInsights: diResult,
        total: totalScore,
      },
    })
  } catch (error) {
    console.error('Error finishing test:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

// PUT /api/answers/update - Update an answer during review mode
async function updateAnswer(request) {
  try {
    const body = await request.json()
    const { sessionId, questionId, selectedOptions } = body

    // Parse the selected options if it's a string
    let parsedOptions = selectedOptions
    if (typeof selectedOptions === 'string') {
      try {
        parsedOptions = JSON.parse(selectedOptions)
      } catch (e) {
        parsedOptions = selectedOptions
      }
    }

    // Get the question to check answer
    const { data: question, error: questionError } = await supabase
      .from('questions')
      .select('answer_key, difficulty_level')
      .eq('question_id', questionId)
      .single()

    if (questionError) throw questionError

    // Check correctness
    const isCorrect = JSON.stringify(parsedOptions) === JSON.stringify(question.answer_key)

    // Update the existing answer
    const { data, error } = await supabase
      .from('user_answers')
      .update({
        selected_options: parsedOptions,
        is_correct: isCorrect,
        points_awarded: isCorrect ? question.difficulty_level : 0,
      })
      .eq('session_id', sessionId)
      .eq('question_id', questionId)
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({
      success: true,
      isCorrect,
    })
  } catch (error) {
    console.error('Error updating answer:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

// GET /api/session/:id - Get session details with scores
async function getSession(request) {
  try {
    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('sessionId')

    const { data: session, error } = await supabase
      .from('test_sessions')
      .select('*')
      .eq('session_id', sessionId)
      .single()

    if (error) throw error

    return NextResponse.json({
      success: true,
      session,
    })
  } catch (error) {
    console.error('Error fetching session:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

// ============================================================================
// ROUTE HANDLERS
// ============================================================================

export async function GET(request) {
  const { pathname } = new URL(request.url)

  if (pathname.includes('/api/questions/next')) {
    return getNextQuestion(request)
  }

  if (pathname.includes('/api/session')) {
    return getSession(request)
  }

  return NextResponse.json({ message: 'GMAT Focus Edition API' })
}

export async function POST(request) {
  const { pathname } = new URL(request.url)

  if (pathname.includes('/api/sessions')) {
    return createSession(request)
  }

  if (pathname.includes('/api/answers')) {
    return submitAnswer(request)
  }

  if (pathname.includes('/api/finish-test')) {
    return finishTest(request)
  }

  return NextResponse.json(
    { error: 'Not found' },
    { status: 404 }
  )
}

export async function PUT(request) {
  const { pathname } = new URL(request.url)

  if (pathname.includes('/api/answers/update')) {
    return updateAnswer(request)
  }

  return NextResponse.json(
    { error: 'Not found' },
    { status: 404 }
  )
}