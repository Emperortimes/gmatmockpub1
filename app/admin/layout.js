'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { BookOpen, FileText, LogOut, LayoutDashboard } from 'lucide-react'

export default function AdminLayout({ children }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    checkAdminAccess()
  }, [])

  const checkAdminAccess = async () => {
    try {
      // Step 1: Check if user is authenticated
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      
      if (authError || !user) {
        console.log('No authenticated user, redirecting to login')
        router.push('/login')
        return
      }

      // Step 2: Query the users table to get the role
      const { data: userData, error: roleError } = await supabase
        .from('users')
        .select('role')
        .eq('user_id', user.id)
        .single()

      if (roleError) {
        console.error('Error fetching user role:', roleError)
        router.push('/dashboard')
        return
      }

      // Step 3: Check if role is ADMIN
      if (userData.role !== 'ADMIN') {
        console.log('User role is not ADMIN:', userData.role)
        router.push('/dashboard')
        return
      }

      // User is authenticated and has ADMIN role
      setUser(user)
      setIsAdmin(true)
    } catch (error) {
      console.error('Error checking admin access:', error)
      router.push('/dashboard')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  // Loading state - prevent flicker
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
          <p className="text-white text-lg">Verifying admin access...</p>
        </div>
      </div>
    )
  }

  // If not admin, show nothing (will redirect)
  if (!isAdmin) {
    return null
  }

  const navigation = [
    { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
    { name: 'Questions', href: '/admin/questions', icon: BookOpen },
    { name: 'Stimuli', href: '/admin/stimuli', icon: FileText },
  ]

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="w-64 bg-gray-900 text-white flex flex-col">
        <div className="p-6 border-b border-gray-800">
          <h1 className="text-2xl font-bold">GMAT Admin</h1>
          <p className="text-sm text-gray-400 mt-1">Question Bank Manager</p>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {navigation.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{item.name}</span>
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-gray-800">
          <div className="text-sm text-gray-400 mb-2">
            <div className="font-medium text-white">{user?.email}</div>
            <div className="text-xs text-green-400 mt-1">Admin Access</div>
          </div>
          <Button
            onClick={handleLogout}
            variant="outline"
            className="w-full bg-gray-800 border-gray-700 text-white hover:bg-gray-700"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        {children}
      </div>
    </div>
  )
}
