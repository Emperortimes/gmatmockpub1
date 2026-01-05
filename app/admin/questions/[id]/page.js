'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ArrowLeft, Save } from 'lucide-react'

export default function EditQuestion() {
  const router = useRouter()
  const params = useParams()
  const questionId = params.id

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [stimuli, setStimuli] = useState([])
  const [formData, setFormData] = useState(null)

  useEffect(() => {
    if (questionId) {
      loadQuestion()
      loadStimuli()
    }
  }, [questionId])

  const loadQuestion = async () => {
    try {
      const { data, error } = await supabase
        .from('questions')
        .select('*')
        .eq('question_id', questionId)
        .single()

      if (error) throw error

      setFormData({
        section: data.section,
        type: data.type,
        difficulty_level: data.difficulty_level,
        topic_tag: data.topic_tag || '',
        sub_topic_tag: data.sub_topic_tag || '',
        content_html: data.content_html,
        stimulus_id: data.stimulus_id || '',
        rendering_type: data.rendering_type,
        options_data: Array.isArray(data.options_data) ? data.options_data : ['', '', '', '', ''],
        answer_key: String(data.answer_key),
        explanation_html: data.explanation_html || '',
        status: data.status,
      })
    } catch (error) {
      console.error('Error loading question:', error)
      alert('Failed to load question')
    } finally {
      setLoading(false)
    }
  }

  const loadStimuli = async () => {
    try {
      const { data, error } = await supabase
        .from('stimuli')
        .select('stimulus_id, type, content_json')
        .order('created_at', { ascending: false })

      if (error) throw error
      setStimuli(data || [])
    } catch (error) {
      console.error('Error loading stimuli:', error)
    }
  }

  const getStimulusLabel = (stimulus) => {
    try {
      const content = typeof stimulus.content_json === 'string'
        ? JSON.parse(stimulus.content_json)
        : stimulus.content_json
      const title = content?.title || content?.tab_title || 'Untitled'
      return `${stimulus.type} - ${title.substring(0, 50)}`
    } catch {
      return `${stimulus.type} - ${stimulus.stimulus_id.substring(0, 8)}`
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)

    try {
      const options = formData.options_data.filter(opt => opt.trim() !== '')

      const questionData = {
        section: formData.section,
        type: formData.type,
        difficulty_level: parseInt(formData.difficulty_level),
        topic_tag: formData.topic_tag || null,
        sub_topic_tag: formData.sub_topic_tag || null,
        content_html: formData.content_html,
        stimulus_id: formData.stimulus_id || null,
        rendering_type: formData.rendering_type,
        options_data: options,
        answer_key: parseInt(formData.answer_key),
        explanation_html: formData.explanation_html || null,
        status: formData.status,
      }

      const { error } = await supabase
        .from('questions')
        .update(questionData)
        .eq('question_id', questionId)

      if (error) throw error

      router.push('/admin/questions')
    } catch (error) {
      console.error('Error updating question:', error)
      alert('Failed to update question: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  const updateOption = (index, value) => {
    const newOptions = [...formData.options_data]
    newOptions[index] = value
    setFormData({ ...formData, options_data: newOptions })
  }

  if (loading || !formData) {
    return (
      <div className="p-8">
        <div className="text-lg">Loading question...</div>
      </div>
    )
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.back()}
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">Edit Question</h1>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Metadata (same as new) */}
          <div className="lg:col-span-1 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Section</Label>
                  <Select
                    value={formData.section}
                    onValueChange={(value) => setFormData({ ...formData, section: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="QUANT">Quantitative</SelectItem>
                      <SelectItem value="VERBAL">Verbal</SelectItem>
                      <SelectItem value="DI">Data Insights</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Type</Label>
                  <Select
                    value={formData.type}
                    onValueChange={(value) => setFormData({ ...formData, type: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PS">Problem Solving</SelectItem>
                      <SelectItem value="DS">Data Sufficiency</SelectItem>
                      <SelectItem value="CR">Critical Reasoning</SelectItem>
                      <SelectItem value="RC">Reading Comprehension</SelectItem>
                      <SelectItem value="TPA">Two-Part Analysis</SelectItem>
                      <SelectItem value="MSR">Multi-Source Reasoning</SelectItem>
                      <SelectItem value="GI">Graphical Interpretation</SelectItem>
                      <SelectItem value="TA">Table Analysis</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Difficulty Level (1-5)</Label>
                  <Select
                    value={String(formData.difficulty_level)}
                    onValueChange={(value) => setFormData({ ...formData, difficulty_level: parseInt(value) })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - Very Easy</SelectItem>
                      <SelectItem value="2">2 - Easy</SelectItem>
                      <SelectItem value="3">3 - Medium</SelectItem>
                      <SelectItem value="4">4 - Hard</SelectItem>
                      <SelectItem value="5">5 - Very Hard</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Topic Tag</Label>
                  <Input
                    placeholder="e.g., Algebra, Grammar"
                    value={formData.topic_tag}
                    onChange={(e) => setFormData({ ...formData, topic_tag: e.target.value })}
                  />
                </div>

                <div>
                  <Label>Sub-Topic Tag</Label>
                  <Input
                    placeholder="e.g., Quadratic Equations"
                    value={formData.sub_topic_tag}
                    onChange={(e) => setFormData({ ...formData, sub_topic_tag: e.target.value })}
                  />
                </div>

                <div>
                  <Label>Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) => setFormData({ ...formData, status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">Draft</SelectItem>
                      <SelectItem value="LIVE">Live</SelectItem>
                      <SelectItem value="RETIRED">Retired</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Stimulus (Optional)</CardTitle>
              </CardHeader>
              <CardContent>
                <Label>Link to Passage/MSR</Label>
                <Select
                  value={formData.stimulus_id}
                  onValueChange={(value) => setFormData({ ...formData, stimulus_id: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {stimuli.map((stimulus) => (
                      <SelectItem key={stimulus.stimulus_id} value={stimulus.stimulus_id}>
                        {getStimulusLabel(stimulus)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Content (same as new) */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Question Content</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Question Text (HTML supported)</Label>
                  <Textarea
                    placeholder="Enter question text"
                    value={formData.content_html}
                    onChange={(e) => setFormData({ ...formData, content_html: e.target.value })}
                    rows={6}
                    required
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Answer Options</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <RadioGroup value={formData.answer_key} onValueChange={(value) => setFormData({ ...formData, answer_key: value })}>
                  {formData.options_data.map((option, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <RadioGroupItem value={String(index)} id={`option-${index}`} />
                      <Label htmlFor={`option-${index}`} className="sr-only">Correct answer</Label>
                      <Input
                        placeholder={`Option ${String.fromCharCode(65 + index)}`}
                        value={option}
                        onChange={(e) => updateOption(index, e.target.value)}
                        className="flex-1"
                      />
                    </div>
                  ))}
                </RadioGroup>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Explanation (Optional)</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder="Explain why the answer is correct..."
                  value={formData.explanation_html}
                  onChange={(e) => setFormData({ ...formData, explanation_html: e.target.value })}
                  rows={4}
                />
              </CardContent>
            </Card>

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                <Save className="w-4 h-4 mr-2" />
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
