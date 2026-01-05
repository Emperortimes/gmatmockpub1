'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export default function Dashboard() {
  const router = useRouter()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [testMode, setTestMode] = useState('SECTIONAL')
  const [selectedSection, setSelectedSection] = useState('QUANT')
  const [isStarting, setIsStarting] = useState(false)

  useEffect(() => {
    checkUser()
  }, [])

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
    } else {
      setUser(user)
    }
    setLoading(false)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const handleOpenModal = () => {
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setTestMode('SECTIONAL')
    setSelectedSection('QUANT')
  }

  const handleStartTest = async () => {
    if (testMode === 'FULL_MOCK') {
      alert('Full Mock tests are coming soon!')
      return
    }

    if (testMode === 'SECTIONAL' && !selectedSection) {
      alert('Please select a section')
      return
    }

    setIsStarting(true)
    try {
      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          userEmail: user.email,
          mode: testMode,
          section: selectedSection,
        }),
      })

      const data = await response.json()
      
      if (data.success) {
        router.push(`/test-runner?sessionId=${data.sessionId}`)
      } else {
        alert(data.error || 'Failed to start test')
        setIsStarting(false)
      }
    } catch (error) {
      console.error('Error starting test:', error)
      alert('Error starting test. Please try again.')
      setIsStarting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Loading...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto p-6">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">GMAT Focus Edition</h1>
          <Button variant="outline" onClick={handleLogout}>
            Logout
          </Button>
        </div>

        <div className="max-w-2xl mx-auto space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Welcome, {user?.user_metadata?.full_name || user?.email}!</CardTitle>
              <CardDescription>Ready to practice for the GMAT Focus Edition?</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                This platform includes three sections: Quantitative Reasoning, Verbal Reasoning, and Data Insights.
                Click below to start your mock test.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Button onClick={handleOpenModal} size="lg" className="w-full">
                  Start Test
                </Button>
                <Button onClick={() => router.push('/analytics')} size="lg" variant="outline" className="w-full">
                  View Analytics
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Test Format</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>• <strong>Quantitative Reasoning:</strong> Problem Solving & Data Sufficiency</li>
                <li>• <strong>Verbal Reasoning:</strong> Reading Comprehension & Critical Reasoning</li>
                <li>• <strong>Data Insights:</strong> Table Analysis, Graphics Interpretation, and more</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Test Configuration Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Configure Your Test</DialogTitle>
            <DialogDescription>
              Choose your test mode and section to begin practice.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* Test Mode Selection */}
            <div className="space-y-3">
              <Label className="text-base font-semibold">Test Mode</Label>
              <RadioGroup value={testMode} onValueChange={setTestMode}>
                <div className="flex items-center space-x-3 space-y-0">
                  <RadioGroupItem value="SECTIONAL" id="sectional" />
                  <Label htmlFor="sectional" className="font-normal cursor-pointer">
                    Sectional Practice
                  </Label>
                </div>
                <div className="flex items-center space-x-3 space-y-0 opacity-50">
                  <RadioGroupItem value="FULL_MOCK" id="full-mock" disabled />
                  <Label htmlFor="full-mock" className="font-normal cursor-not-allowed">
                    Full Mock <span className="text-xs text-muted-foreground">(Coming Soon)</span>
                  </Label>
                </div>
              </RadioGroup>
            </div>

            {/* Section Selection - Only shown for Sectional mode */}
            {testMode === 'SECTIONAL' && (
              <div className="space-y-3">
                <Label htmlFor="section" className="text-base font-semibold">
                  Select Section
                </Label>
                <Select value={selectedSection} onValueChange={setSelectedSection}>
                  <SelectTrigger id="section">
                    <SelectValue placeholder="Choose a section" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="QUANT">Quantitative Reasoning</SelectItem>
                    <SelectItem value="VERBAL">Verbal Reasoning</SelectItem>
                    <SelectItem value="DI">Data Insights</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Info Box */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-sm text-blue-900">
                {testMode === 'SECTIONAL' ? (
                  <>
                    <strong>Sectional Practice:</strong> Focus on one section at a time to improve specific skills.
                  </>
                ) : (
                  <>
                    <strong>Full Mock:</strong> Complete all three sections in one sitting to simulate the actual GMAT experience.
                  </>
                )}
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={handleCloseModal}
              disabled={isStarting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleStartTest}
              disabled={isStarting || (testMode === 'SECTIONAL' && !selectedSection)}
            >
              {isStarting ? 'Starting...' : 'Start Test'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}