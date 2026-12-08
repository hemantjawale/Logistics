import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Send, Pin, CheckSquare, ShieldCheck, Activity, Plus, Search } from 'lucide-react'
import { api } from '../../lib/api'
import { useAuth } from '../../auth/AuthContext'
import toast from 'react-hot-toast'
import { isAxiosError } from 'axios'
type NamedRef = { _id: string; name: string }
type Message = { _id: string; content: string; createdAt: string; senderUserId?: NamedRef; senderOrgId?: NamedRef; isPinned: boolean }
type Task = { _id: string; title: string; priority: string; status: string; isBlocking: boolean; deadline?: string; assignedToOrgId?: NamedRef; assignedToUserId?: NamedRef; dependsOnTaskIds: { _id: string; title: string; status: string }[] }
type Approval = { _id: string; title: string; approvalType: string; status: string; requestedByOrgId?: NamedRef; requestedByUserId?: NamedRef }
type ActivityEvent = { _id: string; type: string; description: string; createdAt: string }
const errorMessage = (err: unknown) => isAxiosError(err) ? err.response?.data?.error?.message || err.message : err instanceof Error ? err.message : 'Request failed'

export default function CollaborationRoom() {
  const { id: shipmentId } = useParams<{ id: string }>()
  const { socket, user } = useAuth()
  const [activeTab, setActiveTab] = useState<'chat' | 'tasks' | 'approvals' | 'activity'>('chat')
  const [messages, setMessages] = useState<Message[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [taskView, setTaskView] = useState<'list' | 'kanban'>('list')
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskPriority, setNewTaskPriority] = useState('MEDIUM')
  const [dependencyIds, setDependencyIds] = useState<string[]>([])
  const [deadline, setDeadline] = useState('')

  const loadAll = useCallback(async () => {
    if (!shipmentId) return
    try {
      const [mRes, tRes, aRes, actRes] = await Promise.all([
        api.get(`/collaboration/${shipmentId}/messages`, { params: { search: searchQuery || undefined } }),
        api.get(`/collaboration/${shipmentId}/tasks`),
        api.get(`/collaboration/${shipmentId}/approvals`),
        api.get(`/collaboration/${shipmentId}/activity`),
      ])
      setMessages(mRes.data.messages || [])
      setTasks(tRes.data.tasks || [])
      setApprovals(aRes.data.approvals || [])
      setActivity(actRes.data.events || [])
    } catch (err) {
      toast.error(errorMessage(err) || 'Failed to load collaboration workspace')
    }
  }, [shipmentId, searchQuery])

  useEffect(() => {
    void Promise.resolve().then(loadAll)
  }, [loadAll])

  useEffect(() => {
    if (!socket || !shipmentId) return
    socket.emit('join:shipment', { shipmentId })

    const onMsg = (payload: { shipmentId: string; message?: Message }) => {
      if (payload.shipmentId === shipmentId && payload.message) {
        const message = payload.message
        setMessages(prev => prev.some(m => m._id === message._id) ? prev : [...prev, message])
      }
    }
    const onTask = (payload: { shipmentId: string }) => {
      if (payload.shipmentId === shipmentId) loadAll()
    }
    const onApproval = (payload: { shipmentId: string }) => {
      if (payload.shipmentId === shipmentId) loadAll()
    }

    socket.on('shipment:message', onMsg)
    socket.on('shipment:taskUpdated', onTask)
    socket.on('shipment:approvalUpdated', onApproval)

    return () => {
      socket.emit('leave:shipment', { shipmentId })
      socket.off('shipment:message', onMsg)
      socket.off('shipment:taskUpdated', onTask)
      socket.off('shipment:approvalUpdated', onApproval)
    }
  }, [socket, shipmentId, loadAll])

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault()
    if (!newMessage.trim() || !shipmentId) return
    try {
      await api.post(`/collaboration/${shipmentId}/messages`, { content: newMessage })
      setNewMessage('')
    } catch (err) {
      toast.error(errorMessage(err) || 'Failed to send message')
    }
  }

  async function handleTogglePin(messageId: string) {
    try {
      await api.patch(`/collaboration/${shipmentId}/messages/${messageId}/pin`)
      loadAll()
    } catch (err) {
      toast.error(errorMessage(err) || 'Failed to pin message')
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault()
    if (!newTaskTitle.trim() || !shipmentId) return
    try {
      await api.post(`/collaboration/${shipmentId}/tasks`, {
        title: newTaskTitle,
        priority: newTaskPriority,
        dependsOnTaskIds: dependencyIds,
        deadline: deadline ? new Date(deadline).toISOString() : undefined,
      })
      setNewTaskTitle('')
      setDependencyIds([])
      setDeadline('')
      toast.success('Task created')
      loadAll()
    } catch (err) {
      toast.error(errorMessage(err) || 'Failed to create task')
    }
  }

  async function handleTaskStatus(taskId: string, status: string) {
    try {
      await api.patch(`/collaboration/${shipmentId}/tasks/${taskId}/status`, { status })
      toast.success(`Task marked ${status}`)
      loadAll()
    } catch (err) {
      toast.error(errorMessage(err) || 'Cannot update task')
    }
  }

  async function handleDecideApproval(approvalId: string, decision: 'APPROVED' | 'REJECTED') {
    const comment = decision === 'REJECTED' ? window.prompt('Rejection reason:') || 'Rejected' : 'Approved'
    try {
      await api.patch(`/collaboration/${shipmentId}/approvals/${approvalId}/decide`, {
        decision,
        comment,
        rejectionReason: decision === 'REJECTED' ? comment : undefined,
      })
      toast.success(`Approval ${decision.toLowerCase()}`)
      loadAll()
    } catch (err) {
      toast.error(errorMessage(err) || 'Failed to submit decision')
    }
  }

  const kanbanCols = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_APPROVAL', 'OVERDUE', 'COMPLETED', 'REJECTED', 'CANCELLED']

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Shipment Collaboration Room</h1>
          <p className="text-xs text-slate-500">Real-time multi-organization messaging, task dependencies, and approvals</p>
        </div>
        <Link
          to={`/app/passport/${shipmentId}`}
          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white"
        >
          Back to Digital Passport
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto">
        {[
          { key: 'chat', label: `Messages (${messages.length})`, icon: Send },
          { key: 'tasks', label: `Tasks (${tasks.length})`, icon: CheckSquare },
          { key: 'approvals', label: `Approvals (${approvals.length})`, icon: ShieldCheck },
          { key: 'activity', label: 'Activity Feed', icon: Activity },
        ].map((t) => {
          const Icon = t.icon
          const active = activeTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key as typeof activeTab)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Chat Panel */}
      {activeTab === 'chat' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-4 flex flex-col h-[560px]">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search shipment conversation..."
              className="flex-1 bg-transparent text-xs outline-none text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 py-4">
            {messages.map((m) => {
              const isMe = String(m.senderUserId?._id || m.senderUserId) === String(user?.id || user?._id)
              return (
                <div
                  key={m._id}
                  className={`p-3 rounded-xl max-w-xl ${
                    m.isPinned
                      ? 'border-2 border-amber-400 bg-amber-50/50 dark:bg-amber-500/10'
                      : isMe
                        ? 'ml-auto bg-indigo-50 dark:bg-indigo-500/20'
                        : 'bg-slate-50 dark:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[11px]">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {m.senderUserId?.name || 'System'}
                      {m.senderOrgId?.name ? ` (${m.senderOrgId.name})` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">{new Date(m.createdAt).toLocaleTimeString()}</span>
                      <button type="button" onClick={() => handleTogglePin(m._id)} title="Pin message">
                        <Pin className={`h-3.5 w-3.5 ${m.isPinned ? 'text-amber-500' : 'text-slate-400'}`} />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 mt-1">{m.content}</p>
                </div>
              )
            })}
          </div>

          <form onSubmit={handleSendMessage} className="pt-3 border-t border-slate-100 dark:border-white/10 flex gap-2">
            <input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Message authorized shipment stakeholders..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs outline-none border border-slate-200 dark:border-white/10"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* Tasks Panel */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
            <form onSubmit={handleCreateTask} className="flex flex-1 flex-wrap gap-2 w-full">
              <input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="New task title..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
              />
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <label className="text-xs">Prerequisite tasks
                <select multiple aria-label="Prerequisite tasks" value={dependencyIds} onChange={e => setDependencyIds(Array.from(e.target.selectedOptions, o => o.value))} className="block rounded border p-2 dark:bg-slate-800">
                  {tasks.map(task => <option key={task._id} value={task._id}>{task.title} ({task.status})</option>)}
                </select>
              </label>
              <label className="text-xs">Deadline<input aria-label="Task deadline" type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)} className="block rounded border p-2 dark:bg-slate-800" /></label>
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1">
                <Plus className="h-4 w-4" /> Add Task
              </button>
            </form>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTaskView('list')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${taskView === 'list' ? 'bg-white dark:bg-slate-700 shadow-sm' : ''}`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setTaskView('kanban')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${taskView === 'kanban' ? 'bg-white dark:bg-slate-700 shadow-sm' : ''}`}
              >
                Kanban
              </button>
            </div>
          </div>

          {taskView === 'list' ? (
            <div className="space-y-2">
              {tasks.map((t) => (
                <div key={t._id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{t.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{t.priority}</span>
                      {t.isBlocking && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">BLOCKING</span>}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Assigned: {t.assignedToOrgId?.name || t.assignedToUserId?.name || 'Unassigned'}
                      {t.dependsOnTaskIds?.length > 0 && ` • Depends on ${t.dependsOnTaskIds.length} task(s)`}
                    </div>
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) => handleTaskStatus(t._id, e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold"
                  >
                    {kanbanCols.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {kanbanCols.map((col) => (
                <div key={col} className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 p-3 space-y-2">
                  <div className="text-xs font-black text-slate-600 dark:text-slate-300 uppercase">{col.replace('_', ' ')}</div>
                  {tasks
                    .filter((t) => t.status === col)
                    .map((t) => (
                      <div key={t._id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 space-y-2">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{t.title}</div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>{t.priority}</span>
                          {!['COMPLETED', 'CANCELLED', 'REJECTED'].includes(col) && (
                            <button
                              type="button"
                              onClick={() => handleTaskStatus(t._id, 'COMPLETED')}
                              className="text-indigo-600 font-bold hover:underline"
                            >
                              Complete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Approvals */}
      {activeTab === 'approvals' && (
        <div className="space-y-3">
          {approvals.map((a) => (
            <div key={a._id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{a.approvalType}</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{a.title}</div>
                <div className="text-xs text-slate-500 mt-1">
                  Requested by {a.requestedByOrgId?.name || a.requestedByUserId?.name} • Status: <strong>{a.status}</strong>
                </div>
              </div>
              {a.status === 'PENDING' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleDecideApproval(a._id, 'APPROVED')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecideApproval(a._id, 'REJECTED')}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Activity Feed */}
      {activeTab === 'activity' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-4 space-y-3">
          {activity.map((ev) => (
            <div key={ev._id} className="p-3 rounded-xl border border-slate-100 dark:border-white/5 text-xs">
              <div className="font-bold text-slate-800 dark:text-slate-200">{ev.type}</div>
              <div className="text-slate-500 mt-0.5">{ev.description}</div>
              <div className="text-[10px] text-slate-400 mt-1">{new Date(ev.createdAt).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
