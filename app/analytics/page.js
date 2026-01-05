'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { TrendingUp, Target, BookOpen, ArrowLeft, Activity } from 'lucide-react'

export default function Analytics() {
  const router = useRouter()
  const [user, setUser] = useState(null)
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    highestScore: 0,
    testsTaken: 0,
    averageScore: 0,
  })

  useEffect(() => {
    checkUserAndLoadData()
  }, [])

  const checkUserAndLoadData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }
    setUser(user)
    await loadAnalytics(user.id)
  }

  const loadAnalytics = async (userId) => {
    try {
      setLoading(true)

      // Fetch all completed test sessions for this user
      const { data: completedSessions, error } = await supabase
        .from('test_sessions')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'COMPLETED')
        .order('end_time', { ascending: false })

      if (error) throw error

      if (!completedSessions || completedSessions.length === 0) {
        setLoading(false)
        return
      }

      setSessions(completedSessions)

      // Calculate statistics
      const totalScores = completedSessions.map(s => s.total_score || 0)
      const highestScore = Math.max(...totalScores)
      const averageScore = Math.round(totalScores.reduce((a, b) => a + b, 0) / totalScores.length)

      setStats({
        highestScore,
        testsTaken: completedSessions.length,
        averageScore,
      })
    } catch (error) {
      console.error('Error loading analytics:', error)
    } finally {
      setLoading(false)
    }
  }

  // Prepare data for Performance Trend Chart
  const getTrendData = () => {
    return sessions
      .slice()
      .reverse() // Show oldest to newest
      .map((session, index) => ({
        testNumber: `Test ${index + 1}`,
        date: new Date(session.end_time).toLocaleDateString(),
        score: session.total_score || 0,
      }))
  }

  // Prepare data for Weakness Heatmap (Section Comparison)
  const getSectionData = () => {
    if (sessions.length === 0) return []

    // Calculate average scores for each section
    const quantScores = sessions.map(s => s.score_quant || 0).filter(s => s > 0)
    const verbalScores = sessions.map(s => s.score_verbal || 0).filter(s => s > 0)
    const diScores = sessions.map(s => s.score_di || 0).filter(s => s > 0)

    const avgQuant = quantScores.length > 0 
      ? Math.round(quantScores.reduce((a, b) => a + b, 0) / quantScores.length)
      : 0
    const avgVerbal = verbalScores.length > 0
      ? Math.round(verbalScores.reduce((a, b) => a + b, 0) / verbalScores.length)
      : 0
    const avgDI = diScores.length > 0
      ? Math.round(diScores.reduce((a, b) => a + b, 0) / diScores.length)
      : 0

    return [
      {
        section: 'Quantitative',
        score: avgQuant,
        fill: '#3b82f6', // blue
      },
      {
        section: 'Verbal',
        score: avgVerbal,
        fill: '#10b981', // green
      },
      {
        section: 'Data Insights',
        score: avgDI,
        fill: '#8b5cf6', // purple
      },
    ]
  }

  // Get most recent session data
  const getRecentPerformance = () => {
    if (sessions.length === 0) return null
    const recent = sessions[0] // Already sorted by most recent
    return [
      {
        section: 'Quantitative',
        score: recent.score_quant || 0,
        fill: '#3b82f6',
      },
      {
        section: 'Verbal',
        score: recent.score_verbal || 0,
        fill: '#10b981',
      },
      {
        section: 'Data Insights',
        score: recent.score_di || 0,
        fill: '#8b5cf6',
      },
    ]
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Loading analytics...</div>
      </div>
    )
  }

  // Empty State
  if (sessions.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
        <div className="container mx-auto max-w-6xl">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Analytics Hub</h1>
              <p className="text-gray-600 mt-1">Track your GMAT performance over time</p>
            </div>
            <Button variant="outline" onClick={() => router.push('/dashboard')}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
          </div>

          <Card className="text-center py-12">
            <CardContent>
              <Activity className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">No Test Data Yet</h2>
              <p className="text-gray-600 mb-6">
                Complete your first test to see detailed analytics and performance insights.
              </p>
              <Button onClick={() => router.push('/dashboard')} size="lg">
                Take Your First Test
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="container mx-auto max-w-7xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Analytics Hub</h1>
            <p className="text-gray-600 mt-1">Track your GMAT performance over time</p>
          </div>
          <Button variant="outline" onClick={() => router.push('/dashboard')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Highest Score
              </CardTitle>
              <Target className="w-4 h-4 text-yellow-500" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold text-yellow-600">{stats.highestScore}</div>
              <p className="text-xs text-muted-foreground mt-1">
                Out of 805
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Tests Taken
              </CardTitle>
              <BookOpen className="w-4 h-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold text-blue-600">{stats.testsTaken}</div>
              <p className="text-xs text-muted-foreground mt-1">
                Completed sessions
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Average Score
              </CardTitle>
              <TrendingUp className="w-4 h-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold text-green-600">{stats.averageScore}</div>
              <p className="text-xs text-muted-foreground mt-1">
                Mean performance
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Performance Trend Chart */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Performance Trend</CardTitle>
            <CardDescription>
              Your total score progression over time (205-805 scale)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={getTrendData()}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="testNumber" 
                  tick={{ fontSize: 12 }}
                />
                <YAxis 
                  domain={[200, 810]} 
                  ticks={[205, 300, 400, 500, 600, 700, 805]}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip 
                  formatter={(value) => [`${value}`, 'Total Score']}
                  labelFormatter={(label, payload) => {
                    if (payload && payload[0]) {
                      return `${payload[0].payload.testNumber} - ${payload[0].payload.date}`
                    }
                    return label
                  }}
                />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="score" 
                  stroke="#3b82f6" 
                  strokeWidth={3}
                  dot={{ fill: '#3b82f6', r: 6 }}
                  activeDot={{ r: 8 }}
                  name="Total Score"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Section Comparison Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Average Section Performance */}
          <Card>
            <CardHeader>
              <CardTitle>Average Section Performance</CardTitle>
              <CardDescription>
                Overall average scores by section (60-90 scale)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={getSectionData()}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="section" tick={{ fontSize: 11 }} />
                  <YAxis domain={[55, 95]} ticks={[60, 70, 80, 90]} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => [`${value}`, 'Average Score']} />
                  <Bar dataKey="score" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Most Recent Test Performance */}
          <Card>
            <CardHeader>
              <CardTitle>Most Recent Test Performance</CardTitle>
              <CardDescription>
                Latest test breakdown by section
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={getRecentPerformance()}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="section" tick={{ fontSize: 11 }} />
                  <YAxis domain={[55, 95]} ticks={[60, 70, 80, 90]} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => [`${value}`, 'Score']} />
                  <Bar dataKey="score" radius={[8, 8, 0, 0]}>
                    {getRecentPerformance()?.map((entry, index) => (
                      <Bar key={`bar-${index}`} dataKey="score" fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Test History Table */}
        <Card>
          <CardHeader>
            <CardTitle>Test History</CardTitle>
            <CardDescription>
              Detailed results from all completed tests
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Date</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-gray-900">Total Score</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-gray-900">Quant</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-gray-900">Verbal</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-gray-900">Data Insights</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {sessions.map((session) => (
                    <tr key={session.session_id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm">
                        {new Date(session.end_time).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="text-lg font-bold text-blue-600">
                          {session.total_score || 'N/A'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-sm font-medium">
                        {session.score_quant || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-center text-sm font-medium">
                        {session.score_verbal || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-center text-sm font-medium">
                        {session.score_di || 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Bottom Actions */}
        <div className="mt-8 flex justify-center">
          <Button onClick={() => router.push('/dashboard')} size="lg">
            Take Another Test
          </Button>
        </div>
      </div>
    </div>
  )
}
