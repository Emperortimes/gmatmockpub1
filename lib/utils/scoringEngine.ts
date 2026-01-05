/**
 * scoringEngine.ts
 * GMAT Focus Edition Scoring Engine
 * Implements Level-Based Scoring and Step-Adaptive Question Selection
 */

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/**
 * Represents a single answer in the test
 */
interface Answer {
  difficultyLevel: number; // 1-5
  isCorrect: boolean;
}

/**
 * Configuration for section scoring
 */
interface SectionConfig {
  requiredQuestions: number;
  penaltyPerMissing: number;
}

/**
 * Score mapping entry for raw to scaled conversion
 */
interface ScoreMapping {
  minRaw: number;
  maxRaw: number;
  minScaled: number;
  maxScaled: number;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/**
 * Points awarded for correct answers at each difficulty level
 * Level 1: +1, Level 2: +2, Level 3: +3, Level 4: +4, Level 5: +5
 */
const POINTS_PER_LEVEL: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
};

/**
 * Starting difficulty level for all sections
 */
const STARTING_LEVEL = 3;

/**
 * Minimum and maximum difficulty levels
 */
const MIN_LEVEL = 1;
const MAX_LEVEL = 5;

/**
 * Base score before adding points
 */
const BASE_SCORE = 60;

/**
 * GMAT Focus scaled score range
 */
const MIN_SCALED_SCORE = 60;
const MAX_SCALED_SCORE = 90;

/**
 * Default section configuration (can be adjusted per section)
 */
const DEFAULT_SECTION_CONFIG: SectionConfig = {
  requiredQuestions: 21, // Typical GMAT Focus section length
  penaltyPerMissing: 3,  // -3 points per unanswered question
};

/**
 * Score Mapping Table (from FRD Phase 1, Part 4)
 * Maps raw points to GMAT scaled scores (60-90)
 */
const SCORE_MAPPINGS: ScoreMapping[] = [
  { minRaw: 85, maxRaw: 999, minScaled: 85, maxScaled: 90 },
  { minRaw: 65, maxRaw: 84, minScaled: 78, maxScaled: 84 },
  { minRaw: 45, maxRaw: 64, minScaled: 70, maxScaled: 77 },
  { minRaw: 0, maxRaw: 44, minScaled: 60, maxScaled: 69 },
];

// ============================================================================
// QUESTION SELECTION LOGIC (Phase 1, Part 5)
// ============================================================================

/**
 * Determines the next difficulty level based on current performance
 * Implements Step-Adaptive Selection Logic from FRD
 * 
 * @param currentLevel - Current difficulty level (1-5), or null for first question
 * @param isCorrect - Whether the last answer was correct
 * @param history - Array of previously seen question IDs (for future filtering)
 * @returns Next difficulty level (1-5)
 * 
 * Rules:
 * - Start at Level 3 if no current level
 * - Correct answer: +1 level (capped at 5)
 * - Incorrect answer: -1 level (floored at 1)
 * - Boundary behavior: Stay at 5 if correct at 5, stay at 1 if wrong at 1
 */
export function selectNextQuestion(
  currentLevel: number | null,
  isCorrect: boolean,
  history: string[] = []
): number {
  // First question: start at Level 3 (Medium)
  if (currentLevel === null || currentLevel === undefined) {
    return STARTING_LEVEL;
  }

  // Validate current level
  if (currentLevel < MIN_LEVEL || currentLevel > MAX_LEVEL) {
    throw new Error(`Invalid current level: ${currentLevel}. Must be between ${MIN_LEVEL} and ${MAX_LEVEL}`);
  }

  // Apply step logic
  let nextLevel: number;

  if (isCorrect) {
    // Correct: increase difficulty by 1 (max 5)
    nextLevel = Math.min(currentLevel + 1, MAX_LEVEL);
  } else {
    // Incorrect: decrease difficulty by 1 (min 1)
    nextLevel = Math.max(currentLevel - 1, MIN_LEVEL);
  }

  return nextLevel;
}

// ============================================================================
// SCORING LOGIC (Phase 1, Part 4)
// ============================================================================

/**
 * Calculates raw points earned from answers
 * 
 * @param answers - Array of answer objects
 * @returns Total raw points earned
 */
function calculateRawPoints(answers: Answer[]): number {
  let totalPoints = 0;

  for (const answer of answers) {
    // Only award points for correct answers
    if (answer.isCorrect) {
      const level = answer.difficultyLevel;
      
      // Validate level
      if (level < 1 || level > 5) {
        console.warn(`Invalid difficulty level ${level} encountered. Skipping.`);
        continue;
      }

      totalPoints += POINTS_PER_LEVEL[level];
    }
    // Incorrect answers contribute 0 points (but don't penalize)
  }

  return totalPoints;
}

/**
 * Applies penalty for unanswered questions
 * Per FRD: "Subtract 3 points from the raw Section Score for every unanswered question.
 * This is more severe than getting a question wrong, which encourages students to guess."
 * 
 * @param answersProvided - Number of questions answered
 * @param requiredQuestions - Total questions in the section
 * @param penaltyPerMissing - Points to deduct per missing answer
 * @returns Penalty points (negative number)
 */
function calculateUnansweredPenalty(
  answersProvided: number,
  requiredQuestions: number,
  penaltyPerMissing: number
): number {
  const unanswered = Math.max(0, requiredQuestions - answersProvided);
  return -1 * unanswered * penaltyPerMissing;
}

/**
 * Maps raw points to GMAT scaled score (60-90)
 * Uses the Score Mapping Table from FRD with linear interpolation
 * 
 * @param rawPoints - Total raw points earned (after penalties)
 * @returns Scaled score between 60 and 90
 */
function mapToScaledScore(rawPoints: number): number {
  // Handle edge case: extremely low scores
  if (rawPoints < 0) {
    return MIN_SCALED_SCORE;
  }

  // Find the appropriate mapping range
  for (const mapping of SCORE_MAPPINGS) {
    if (rawPoints >= mapping.minRaw && rawPoints <= mapping.maxRaw) {
      // Linear interpolation within the range
      const rawRange = mapping.maxRaw - mapping.minRaw;
      const scaledRange = mapping.maxScaled - mapping.minScaled;
      
      // Avoid division by zero for single-value ranges
      if (rawRange === 0) {
        return mapping.minScaled;
      }

      const position = (rawPoints - mapping.minRaw) / rawRange;
      const scaledScore = mapping.minScaled + (position * scaledRange);
      
      // Round to nearest integer
      return Math.round(scaledScore);
    }
  }

  // Fallback for extremely high scores (beyond mapping table)
  return MAX_SCALED_SCORE;
}

/**
 * Calculates the final section score based on answers
 * Implements the Level-Based Scoring Engine from FRD Phase 1, Part 4
 * 
 * @param answers - Array of answer objects with difficulty level and correctness
 * @param config - Optional section configuration (defaults to 21 questions, -3 per missing)
 * @returns Object containing scaled score (60-90), raw points, and penalties applied
 * 
 * Scoring Logic:
 * 1. Calculate raw points: Level 1 correct = +1, Level 2 = +2, ..., Level 5 = +5
 * 2. Apply unanswered penalty: -3 points per missing question
 * 3. Map to scaled score (60-90) using conversion table
 */
export function calculateSectionScore(
  answers: Answer[],
  config: SectionConfig = DEFAULT_SECTION_CONFIG
): {
  scaledScore: number;
  rawPoints: number;
  basePoints: number;
  unansweredPenalty: number;
  answersProvided: number;
  requiredQuestions: number;
} {
  // Validate input
  if (!Array.isArray(answers)) {
    throw new Error('Answers must be an array');
  }

  // Calculate base points from correct answers
  const basePoints = calculateRawPoints(answers);

  // Calculate penalty for unanswered questions
  const answersProvided = answers.length;
  const unansweredPenalty = calculateUnansweredPenalty(
    answersProvided,
    config.requiredQuestions,
    config.penaltyPerMissing
  );

  // Total raw points = base points + penalty (penalty is negative)
  const rawPoints = basePoints + unansweredPenalty;

  // Map to scaled score (60-90)
  const scaledScore = mapToScaledScore(rawPoints);

  return {
    scaledScore,
    rawPoints,
    basePoints,
    unansweredPenalty,
    answersProvided,
    requiredQuestions: config.requiredQuestions,
  };
}

// ============================================================================
// TOTAL SCORE CALCULATION (Phase 1, Part 4, Section 5)
// ============================================================================

/**
 * Calculates the total GMAT Focus score (205-805) from three section scores
 * Per FRD: "The Total Score is not a simple average. It is a weighted sum of the three section scores."
 * 
 * @param quantScore - Quantitative section score (60-90)
 * @param verbalScore - Verbal section score (60-90)
 * @param diScore - Data Insights section score (60-90)
 * @returns Total score (205-805, ending in 5)
 */
export function calculateTotalScore(
  quantScore: number,
  verbalScore: number,
  diScore: number
): number {
  // Validate input scores
  const scores = [quantScore, verbalScore, diScore];
  for (const score of scores) {
    if (score < MIN_SCALED_SCORE || score > MAX_SCALED_SCORE) {
      throw new Error(`Section score ${score} out of valid range (${MIN_SCALED_SCORE}-${MAX_SCALED_SCORE})`);
    }
  }

  // Step 1: Sum the three section scores
  const sectionSum = quantScore + verbalScore + diScore;

  // Step 2: Map to 205-805 scale using linear interpolation
  // Min possible sum: 60 + 60 + 60 = 180 → 205
  // Max possible sum: 90 + 90 + 90 = 270 → 805
  const minSum = MIN_SCALED_SCORE * 3; // 180
  const maxSum = MAX_SCALED_SCORE * 3; // 270
  const minTotal = 205;
  const maxTotal = 805;

  const position = (sectionSum - minSum) / (maxSum - minSum);
  const totalScore = minTotal + (position * (maxTotal - minTotal));

  // Round to nearest 5 (GMAT Focus scores end in 5)
  return Math.round(totalScore / 5) * 5;
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Helper function to calculate statistics for a set of answers
 * Useful for generating the "Score Summary" transparency log mentioned in FRD
 * 
 * @param answers - Array of answer objects
 * @returns Statistics object with level distribution and accuracy
 */
export function calculateAnswerStatistics(answers: Answer[]): {
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracyRate: number;
  levelDistribution: Record<number, { total: number; correct: number; accuracy: number }>;
  highestLevelReached: number;
  lowestLevelReached: number;
} {
  const stats = {
    totalQuestions: answers.length,
    correctCount: 0,
    incorrectCount: 0,
    accuracyRate: 0,
    levelDistribution: {} as Record<number, { total: number; correct: number; accuracy: number }>,
    highestLevelReached: 0,
    lowestLevelReached: MAX_LEVEL + 1,
  };

  // Initialize level distribution
  for (let level = 1; level <= 5; level++) {
    stats.levelDistribution[level] = { total: 0, correct: 0, accuracy: 0 };
  }

  // Process each answer
  for (const answer of answers) {
    const level = answer.difficultyLevel;

    // Count correct/incorrect
    if (answer.isCorrect) {
      stats.correctCount++;
      stats.levelDistribution[level].correct++;
    } else {
      stats.incorrectCount++;
    }

    // Update level distribution
    stats.levelDistribution[level].total++;

    // Track level range
    stats.highestLevelReached = Math.max(stats.highestLevelReached, level);
    stats.lowestLevelReached = Math.min(stats.lowestLevelReached, level);
  }

  // Calculate accuracy rates
  stats.accuracyRate = stats.totalQuestions > 0
    ? (stats.correctCount / stats.totalQuestions) * 100
    : 0;

  for (let level = 1; level <= 5; level++) {
    const levelData = stats.levelDistribution[level];
    levelData.accuracy = levelData.total > 0
      ? (levelData.correct / levelData.total) * 100
      : 0;
  }

  return stats;
}

/**
 * Simulates a complete test path showing level progression
 * Useful for testing and debugging the adaptive logic
 * 
 * @param responses - Array of booleans representing correct (true) or incorrect (false) answers
 * @returns Array of levels encountered during the test
 */
export function simulateTestPath(responses: boolean[]): number[] {
  const levels: number[] = [];
  let currentLevel: number | null = null;

  for (const isCorrect of responses) {
    const nextLevel = selectNextQuestion(currentLevel, isCorrect, []);
    levels.push(nextLevel);
    currentLevel = nextLevel;
  }

  return levels;
}
