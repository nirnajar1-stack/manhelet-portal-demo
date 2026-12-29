import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  closeTaskWithDocumentation,
  createTask,
  fetchChatter,
  fetchTask,
  fetchTasks,
  postChatter,
  setTaskNeedsAttention,
  updateTaskStatus,
} from '@/api/stubs'
import {
  canChangeTaskStatus,
  canCloseTask,
  canCreateTask,
  canPostInternalChatter,
} from '@/lib/access'
import { users } from '@/data/mock'
import type {
  ChatterMessage,
  ChatterVisibility,
  Task,
  TaskStatus,
  User,
  UserRole,
} from '@/types'

interface AppState {
  currentUser: User
  setRole: (role: UserRole) => void
  switchUser: (userId: string) => void
  tasks: Task[]
  refreshTasks: () => Promise<void>
  getTask: (id: string) => Promise<Task | undefined>
  changeStatus: (taskId: string, status: TaskStatus) => Promise<void>
  toggleNeedsAttention: (taskId: string, value: boolean) => Promise<void>
  closeTask: (
    taskId: string,
    documentation: string,
    visibility?: ChatterVisibility,
  ) => Promise<boolean>
  addChatter: (
    taskId: string,
    body: string,
    visibility: ChatterVisibility,
  ) => Promise<void>
  loadChatter: (taskId: string) => Promise<ChatterMessage[]>
  seenReplyIds: string[]
  markRepliesSeen: (taskId: string) => void
  createNewTask: Parameters<typeof createTask>[0] extends infer T
    ? (input: T) => Promise<Task>
    : never
  searchQuery: string
  setSearchQuery: (q: string) => void
  toast: string | null
  showToast: (msg: string) => void
}

const AppContext = createContext<AppState | null>(null)

const roleDefaultUser: Record<UserRole, string> = {
  matam: 'u-nir',
  molecule: 'u-dana',
  family: 'u-family-alon',
}

const USER_STORAGE_KEY = 'manhelet-portal-demo-user'

function readStoredUser(): User {
  try {
    const id = sessionStorage.getItem(USER_STORAGE_KEY)
    const u = users.find((x) => x.id === id)
    if (u) return u
  } catch {
    /* ignore */
  }
  return users[0]
}

function persistUser(user: User) {
  try {
    sessionStorage.setItem(USER_STORAGE_KEY, user.id)
  } catch {
    /* ignore */
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User>(() => readStoredUser())
  const [tasks, setTasks] = useState<Task[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [seenReplyIds, setSeenReplyIds] = useState<string[]>([])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2800)
  }, [])

  const refreshTasks = useCallback(async () => {
    setTasks(await fetchTasks(currentUser.id))
  }, [currentUser.id])

  const setRole = useCallback((role: UserRole) => {
    const u = users.find((x) => x.id === roleDefaultUser[role])
    if (u) {
      setCurrentUser(u)
      persistUser(u)
      setSeenReplyIds([])
    }
  }, [])

  const switchUser = useCallback((userId: string) => {
    const u = users.find((x) => x.id === userId)
    if (u) {
      setCurrentUser(u)
      persistUser(u)
      setSeenReplyIds([])
    }
  }, [])

  const getTask = useCallback(
    async (id: string) => fetchTask(id, currentUser.id),
    [currentUser.id],
  )

  const markRepliesSeen = useCallback((taskId: string) => {
    setSeenReplyIds((ids) => (ids.includes(taskId) ? ids : [...ids, taskId]))
  }, [])

  const changeStatus = useCallback(
    async (taskId: string, status: TaskStatus) => {
      if (!canChangeTaskStatus(currentUser)) {
        showToast('לנציג המשרד אין הרשאה לשנות סטטוס')
        return
      }
      if (status === 'done' || status === 'closed') {
        showToast('לסגירה יש להשתמש בפעולת סגירה עם תיעוד')
        return
      }
      const current = await fetchTask(taskId, currentUser.id)
      if (!current) {
        showToast('אין הרשאה למשימה')
        return
      }
      if (current.status === 'done' || current.status === 'closed') {
        showToast('משימה שהושלמה או נסגרה אינה נפתחת מחדש מעדכון סטטוס')
        return
      }
      try {
        await updateTaskStatus(taskId, status, { actorId: currentUser.id })
        await refreshTasks()
        showToast('הסטטוס עודכן')
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'עדכון הסטטוס נכשל')
      }
    },
    [currentUser, refreshTasks, showToast],
  )

  const toggleNeedsAttention = useCallback(
    async (taskId: string, value: boolean) => {
      if (!canChangeTaskStatus(currentUser)) {
        showToast('לנציג המשרד אין הרשאה לשנות סימון טיפול')
        return
      }
      try {
        await setTaskNeedsAttention(taskId, value, currentUser.id)
        await refreshTasks()
        showToast(value ? 'סומן כדורש טיפול' : 'הוסר סימון דורש טיפול')
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'עדכון הסימון נכשל')
      }
    },
    [currentUser, refreshTasks, showToast],
  )

  const closeTask = useCallback(
    async (
      taskId: string,
      documentation: string,
      visibility: ChatterVisibility = 'shared',
    ) => {
      if (!canCloseTask(currentUser)) {
        showToast('לנציג המשרד אין הרשאה לסגור משימה')
        return false
      }
      try {
        await closeTaskWithDocumentation({
          taskId,
          authorId: currentUser.id,
          documentation,
          visibility,
        })
        await refreshTasks()
        showToast('המשימה נסגרה עם תיעוד. הרשימה והמונים עודכנו.')
        return true
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'סגירה נכשלה')
        return false
      }
    },
    [currentUser, refreshTasks, showToast],
  )

  const addChatter = useCallback(
    async (taskId: string, body: string, visibility: ChatterVisibility) => {
      if (visibility === 'internal' && !canPostInternalChatter(currentUser)) {
        showToast('לנציג המשרד אין הרשאה להודעות פנימיות')
        return
      }
      try {
        await postChatter({
          taskId,
          authorId: currentUser.id,
          body,
          visibility,
        })
        markRepliesSeen(taskId)
        await refreshTasks()
        showToast('התגובה נשמרה והרשימה עודכנה')
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'שמירת התגובה נכשלה')
      }
    },
    [currentUser, markRepliesSeen, refreshTasks, showToast],
  )

  const loadChatter = useCallback(
    async (taskId: string) => fetchChatter(taskId, currentUser.id),
    [currentUser.id],
  )

  const createNewTask = useCallback(
    async (input: Parameters<typeof createTask>[0]) => {
      if (!canCreateTask(currentUser)) {
        showToast('אין הרשאה ליצור משימה')
        throw new Error('אין הרשאה ליצור משימה')
      }
      const task = await createTask({
        ...input,
        actorUserId: currentUser.id,
        creatorId: currentUser.id,
      })
      await refreshTasks()
      showToast(`משימה ${task.number} נוצרה`)
      return task
    },
    [currentUser, refreshTasks, showToast],
  )

  const value = useMemo(
    () => ({
      currentUser,
      setRole,
      switchUser,
      tasks,
      refreshTasks,
      getTask,
      changeStatus,
      toggleNeedsAttention,
      closeTask,
      addChatter,
      loadChatter,
      createNewTask,
      searchQuery,
      setSearchQuery,
      toast,
      showToast,
      seenReplyIds,
      markRepliesSeen,
    }),
    [
      currentUser,
      setRole,
      switchUser,
      tasks,
      refreshTasks,
      getTask,
      changeStatus,
      toggleNeedsAttention,
      closeTask,
      addChatter,
      loadChatter,
      createNewTask,
      searchQuery,
      toast,
      showToast,
      seenReplyIds,
      markRepliesSeen,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
