import { COMM_TYPES, TASK_PRIORITIES, opts } from '../../../constants/crm.js'

// Field configs shared by more than one page
export const COMM_FIELDS = (withStartup = true) => [
  ...(withStartup ? [{ key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true }] : []),
  { key: 'date', label: 'Date', type: 'datetime', required: true, default: () => new Date().toISOString().slice(0, 16) },
  { key: 'type', label: 'Type', type: 'select', required: true, default: 'email', options: opts(COMM_TYPES) },
  { key: 'subject', label: 'Subject', type: 'text', required: true, span: 2 },
  { key: 'sender', label: 'Sender', type: 'text' },
  { key: 'recipient', label: 'Recipient', type: 'text' },
  { key: 'summary', label: 'Summary', type: 'textarea' },
  { key: 'followUpRequired', label: 'Follow-up', type: 'checkbox', placeholder: 'A follow-up is needed' },
  { key: 'nextFollowUp', label: 'Next follow-up date', type: 'date', showIf: (f) => f.followUpRequired },
  { key: 'followUpDone', label: 'Follow-up status', type: 'checkbox', placeholder: 'Follow-up completed', showIf: (f) => f.followUpRequired },
]

export const TASK_FIELDS = (kind) => [
  { key: 'title', label: kind === 'approval' ? 'What needs approval' : 'Task', type: 'text', required: true, span: 2 },
  { key: 'description', label: 'Details', type: 'textarea' },
  { key: 'kind', label: 'Type', type: 'select', required: true, default: kind, options: [{ id: 'task', label: 'Task' }, { id: 'approval', label: 'Approval request' }] },
  { key: 'assignee', label: kind === 'approval' ? 'Approver' : 'Assigned to', type: 'lookup', lookup: 'member' },
  { key: 'dueDate', label: 'Due date', type: 'date' },
  { key: 'priority', label: 'Priority', type: 'select', required: true, default: 'medium', options: opts(TASK_PRIORITIES) },
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup' },
  { key: 'scheme', label: 'Scheme', type: 'lookup', lookup: 'scheme' },
  {
    key: 'status', label: 'Status', type: 'select', required: true, default: kind === 'approval' ? 'pending' : 'todo',
    options: kind === 'approval' ? opts(['pending', 'approved', 'rejected']) : opts(['todo', 'in_progress', 'done', 'cancelled']),
  },
]
