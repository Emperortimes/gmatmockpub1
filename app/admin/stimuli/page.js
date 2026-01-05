'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Plus, Search, Edit, Trash2 } from 'lucide-react'

export default function StimuliPage() {
  const router = useRouter()
  const [stimuli, setStimuli] = useState([])
  const [filteredStimuli, setFilteredStimuli] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [stimulusToDelete, setStimulusToDelete] = useState(null)

  useEffect(() => {
    loadStimuli()
  }, [])

  useEffect(() => {
    filterStimuli()
  }, [searchTerm, stimuli])

  const loadStimuli = async () => {
    try {
      const { data, error } = await supabase
        .from('stimuli')
        .select('stimulus_id, type, content_json, created_at')
        .order('created_at', { ascending: false })

      if (error) throw error
      setStimuli(data || [])
    } catch (error) {
      console.error('Error loading stimuli:', error)
    } finally {
      setLoading(false)
    }
  }

  const filterStimuli = () => {
    if (!searchTerm) {
      setFilteredStimuli(stimuli)
    } else {
      const filtered = stimuli.filter(
        (s) =>
          s.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
          getTitle(s).toLowerCase().includes(searchTerm.toLowerCase())
      )
      setFilteredStimuli(filtered)
    }
  }

  const getTitle = (stimulus) => {
    try {
      const content = typeof stimulus.content_json === 'string'
        ? JSON.parse(stimulus.content_json)
        : stimulus.content_json
      return content?.title || content?.tab_title || 'Untitled'
    } catch {
      return 'Untitled'
    }
  }

  const getPreview = (stimulus) => {
    try {
      const content = typeof stimulus.content_json === 'string'
        ? JSON.parse(stimulus.content_json)
        : stimulus.content_json
      const text = content?.body || content?.text || ''
      return text.replace(/<[^>]*>/g, '').substring(0, 100) + '...'
    } catch {
      return 'Preview not available'
    }
  }

  const handleDelete = async () => {
    if (!stimulusToDelete) return

    try {
      const { error } = await supabase
        .from('stimuli')
        .delete()
        .eq('stimulus_id', stimulusToDelete)

      if (error) throw error

      setStimuli(stimuli.filter((s) => s.stimulus_id !== stimulusToDelete))
      setDeleteDialogOpen(false)
      setStimulusToDelete(null)
    } catch (error) {
      console.error('Error deleting stimulus:', error)
      alert('Failed to delete stimulus: ' + error.message)
    }
  }

  const getTypeColor = (type) => {
    const colors = {
      PASSAGE: 'bg-blue-100 text-blue-800',
      MSR_TABS: 'bg-purple-100 text-purple-800',
    }
    return colors[type] || 'bg-gray-100 text-gray-800'
  }

  if (loading) {
    return (
      <div className=\"p-8\">
        <div className=\"text-lg\">Loading stimuli...</div>
      </div>
    )
  }

  return (
    <div className=\"p-8\">
      {/* Header */}
      <div className=\"flex items-center justify-between mb-6\">
        <div>
          <h1 className=\"text-3xl font-bold text-gray-900\">Stimuli</h1>
          <p className=\"text-gray-600 mt-1\">
            {filteredStimuli.length} stimul{filteredStimuli.length !== 1 ? 'i' : 'us'} found
          </p>
        </div>
        <Button onClick={() => router.push('/admin/stimuli/new')}>
          <Plus className=\"w-4 h-4 mr-2\" />
          Add Stimulus
        </Button>
      </div>

      {/* Search */}
      <div className=\"mb-6\">
        <div className=\"relative\">
          <Search className=\"absolute left-3 top-3 h-4 w-4 text-gray-400\" />
          <Input
            placeholder=\"Search by type or title...\"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className=\"pl-10\"
          />
        </div>
      </div>

      {/* Table */}
      <div className=\"bg-white rounded-lg border\">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Preview</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className=\"text-right\">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStimuli.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className=\"text-center py-8 text-gray-500\">
                  No stimuli found. Create your first stimulus to get started.
                </TableCell>
              </TableRow>
            ) : (
              filteredStimuli.map((stimulus) => (
                <TableRow key={stimulus.stimulus_id}>
                  <TableCell>
                    <Badge className={getTypeColor(stimulus.type)}>
                      {stimulus.type}
                    </Badge>
                  </TableCell>
                  <TableCell className=\"font-medium\">
                    {getTitle(stimulus)}
                  </TableCell>
                  <TableCell className=\"text-sm text-gray-600 max-w-md truncate\">
                    {getPreview(stimulus)}
                  </TableCell>
                  <TableCell className=\"text-sm text-gray-600\">
                    {new Date(stimulus.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className=\"text-right\">
                    <div className=\"flex justify-end gap-2\">
                      <Button
                        size=\"sm\"
                        variant=\"outline\"
                        onClick={() => router.push(`/admin/stimuli/${stimulus.stimulus_id}`)}
                      >
                        <Edit className=\"w-4 h-4\" />
                      </Button>
                      <Button
                        size=\"sm\"
                        variant=\"outline\"
                        onClick={() => {
                          setStimulusToDelete(stimulus.stimulus_id)
                          setDeleteDialogOpen(true)
                        }}
                      >
                        <Trash2 className=\"w-4 h-4 text-red-600\" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Stimulus</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this stimulus? Questions linked to it will lose their passage/MSR content.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant=\"outline\" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant=\"destructive\" onClick={handleDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
