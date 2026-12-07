/**
 * 快捷短语 —— 浏览器半区。
 *
 * 输入框右侧（模型选择左侧）的方框闪电按钮；点开后在按钮上方弹出表格式面板：
 *   - 最多 20 条短语，每条行尾有独立编辑按钮；
 *   - 点击一条 → 插入到当前光标处（不覆盖已输入内容）；
 *   - 悬停按钮显示提示，鼠标移开即消失。
 *
 * 数据经 /quick-phrases 路由读写宿主半区的 phrases.json。
 */
window.__ModuleLoader__.load({
  id: 'dsh-quick-phrases',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'quick-phrases'
    const API = '/quick-phrases'
    const SLOT = 'conversation.input.right'
    const MAX_ITEMS = 20
    const MAX_TEXT = 500

    const DICT = {
      zh: {
        'trigger.aria': '快捷短语',
        'trigger.tip': '快捷短语',
        title: '快捷短语',
        'col.phrase': '短语内容',
        'col.action': '操作',
        edit: '编辑',
        save: '保存',
        cancel: '取消',
        add: '添加快捷短语',
        'search.placeholder': '搜索短语',
        'search.empty': '没有匹配的短语',
        sendNowHint: '开启后点击短语直接发送，关闭则追加到光标处',
        'batch.manage': '管理',
        'batch.selected': '已选 {n} 项',
        'batch.selectAll': '全选',
        'batch.delete': '删除',
        'batch.confirm': '确认删除',
        'batch.done': '完成',
        'batch.up': '上移',
        'batch.down': '下移',
        'batch.select': '选择这条短语',
        sendNow: '立即发送',
        drag: '拖动排序',
        delete: '删除',
        'edit.placeholder': '输入短语内容',
        loading: '加载中…',
        empty: '还没有快捷短语，点下面的按钮添加一条',
        'limit.reached': '已达上限（20 条）',
        'error.noInput': '当前输入框不可编辑',
        'error.conflict': '草稿刚变过，再点一次',
        'error.limit': '最多只能添加 20 条',
        'error.save': '保存失败',
      },
      en: {
        'trigger.aria': 'Quick phrases',
        'trigger.tip': 'Quick phrases',
        title: 'Quick phrases',
        'col.phrase': 'Phrase',
        'col.action': 'Actions',
        edit: 'Edit',
        save: 'Save',
        cancel: 'Cancel',
        add: 'Add quick phrase',
        'search.placeholder': 'Search phrases',
        'search.empty': 'No matching phrases',
        sendNowHint: 'When on, clicking a phrase sends it immediately; when off, it is appended at the caret',
        'batch.manage': 'Manage',
        'batch.selected': '{n} selected',
        'batch.selectAll': 'Select all',
        'batch.delete': 'Delete',
        'batch.confirm': 'Confirm delete',
        'batch.done': 'Done',
        'batch.up': 'Move up',
        'batch.down': 'Move down',
        'batch.select': 'Select this phrase',
        sendNow: 'Send immediately',
        drag: 'Reorder',
        delete: 'Delete',
        'edit.placeholder': 'Enter the phrase text',
        loading: 'Loading…',
        empty: 'No quick phrases yet. Add one below.',
        'limit.reached': 'Limit reached (20)',
        'error.noInput': 'The composer is not editable right now',
        'error.conflict': 'The draft just changed — click again',
        'error.limit': 'You can add at most 20 phrases',
        'error.save': 'Failed to save',
      },
    }

    let boundT = null

    function format(text, params) {
      if (typeof text !== 'string') return ''
      if (params === undefined || params === null) return text
      return text.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])))
    }

    function zhT(key, params) {
      return format(DICT.zh[key] ?? key, params)
    }

    function tr(key, params) {
      return (boundT ?? zhT)(key, params)
    }

    function translator(props) {
      return props && typeof props.t === 'function' ? props.t : tr
    }

    function messageOf(error) {
      if (!error) return ''
      if (typeof error === 'string') return error
      if (typeof error.message === 'string' && error.message !== '') return error.message
      return String(error)
    }

    async function requestJson(url, options) {
      const response = await fetch(url, options)
      let body = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      if (!response.ok || !body || body.ok !== true) {
        const detail = body && (body.message || body.error) ? String(body.message || body.error) : ''
        throw new Error(detail === '' ? `HTTP ${response.status}` : detail)
      }
      return body.value
    }

    function newId() {
      return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
    }

    // ------------------------------------------------------------ 图标

    /** 方框内一道闪电：单层框。 */
    function lightning(size) {
      const s = size || 20
      return h('svg', {
        width: s, height: s, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': true,
      },
      h('rect', { x: 2.2, y: 2.2, width: 15.6, height: 15.6, rx: 4.2, stroke: 'currentColor', strokeWidth: 1.4 }),
      h('path', { d: 'M12.1 3.6 5.9 11.1h3.9l-1.2 5.3 6.5-7.9h-3.9l.9-4.9Z', fill: 'currentColor' }))
    }

    function plusIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M8 3.5v9M3.5 8h9', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function arrowIcon(direction) {
      const d = direction < 0
        ? 'M8 12.5V3.5M8 3.5 4.5 7M8 3.5l3.5 3.5'
        : 'M8 3.5v9M8 12.5l-3.5-3.5M8 12.5l3.5-3.5'
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d,
          stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function checkIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M3.5 8.5 6.5 11.5 12.5 4.5',
          stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function dragIcon() {
      const dots = []
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          dots.push(h('circle', {
            key: `${row}-${col}`,
            cx: 5 + col * 6,
            cy: 4 + row * 4,
            r: 1.3,
            fill: 'currentColor',
          }))
        }
      }
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true }, dots)
    }

    function pencil() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M11.3 2.4a1.7 1.7 0 0 1 2.4 2.4l-8 8-3.2.8.8-3.2 8-8Z',
          stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round',
        }))
    }

    // ------------------------------------------------------------ 错误边界

    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      componentDidCatch(error) {
        try {
          console.error('[quick-phrases] 界面渲染失败：', error)
        } catch {
          /* 忽略 */
        }
      }

      render() {
        return this.state.failed ? null : this.props.children
      }
    }

    // ------------------------------------------------------------ 主组件

    function QuickPhrasesButton(props) {
      const t = translator(props)
      const [open, setOpen] = React.useState(false)
      const [items, setItems] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [editing, setEditing] = React.useState(-1)
      const [editText, setEditText] = React.useState('')
      const [adding, setAdding] = React.useState(false)
      const [addText, setAddText] = React.useState('')
      const [anchor, setAnchor] = React.useState(null)
      const [dragIndex, setDragIndex] = React.useState(-1)
      const [query, setQuery] = React.useState('')
      const [batchMode, setBatchMode] = React.useState(false)
      const [selected, setSelected] = React.useState(() => new Set())
      const [confirmDelete, setConfirmDelete] = React.useState(false)
      const [sendNow, setSendNow] = React.useState(() => {
        try {
          return window.localStorage.getItem('quick-phrases.send-now') === '1'
        } catch {
          return false
        }
      })

      const btnRef = React.useRef(null)
      const panelRef = React.useRef(null)
      const editInputRef = React.useRef(null)
      const addInputRef = React.useRef(null)
      const bodyRef = React.useRef(null)
      const itemsRef = React.useRef(items)
      const dragIndexRef = React.useRef(-1)
      const dragOrder = React.useRef('')
      const rowPointerDown = React.useRef(false)

      // 标准 Session 槽位属性：草稿与版本号用于回退时插到草稿末尾。
      const draft = props.useInput((state) => state.draft)
      const draftRev = props.useInput((state) => state.draftRev)

      const measure = React.useCallback(() => {
        const el = btnRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        const width = Math.min(476, window.innerWidth - 24)
        let right = window.innerWidth - rect.right
        if (window.innerWidth - right - width < 8) right = window.innerWidth - width - 8
        setAnchor({ right: Math.max(8, right), bottom: window.innerHeight - rect.top + 10, width })
      }, [])

      const toggle = React.useCallback(() => {
        setOpen((value) => {
          if (value) {
            setEditing(-1)
            setAdding(false)
            setQuery('')
            setError('')
            setBatchMode(false)
            setSelected(new Set())
            setConfirmDelete(false)
            dragIndexRef.current = -1
            setDragIndex(-1)
          }
          return !value
        })
      }, [])

      const closePanel = React.useCallback(() => {
        setOpen(false)
        setEditing(-1)
        setAdding(false)
        setQuery('')
        setBatchMode(false)
        setSelected(new Set())
        setConfirmDelete(false)
        dragIndexRef.current = -1
        setDragIndex(-1)
      }, [])

      // 打开时加载列表
      React.useEffect(() => {
        if (!open) return undefined
        let cancelled = false
        setBatchMode(false)
        setSelected(new Set())
        setItems(null)
        setError('')
        requestJson(API)
          .then((value) => {
            if (!cancelled) setItems(Array.isArray(value.items) ? value.items : [])
          })
          .catch((reason) => {
            if (cancelled) return
            setItems([])
            setError(messageOf(reason))
          })
        return () => {
          cancelled = true
        }
      }, [open])

      // 打开期间跟随按钮位置
      React.useEffect(() => {
        if (!open) return undefined
        measure()
        const onMove = () => measure()
        window.addEventListener('scroll', onMove, true)
        window.addEventListener('resize', onMove)
        return () => {
          window.removeEventListener('scroll', onMove, true)
          window.removeEventListener('resize', onMove)
        }
      }, [open, measure])

      // 点外部 / Esc 关闭
      React.useEffect(() => {
        if (!open) return undefined
        const onDown = (event) => {
          const target = event.target
          if (panelRef.current && panelRef.current.contains(target)) return
          if (btnRef.current && btnRef.current.contains(target)) return
          closePanel()
        }
        const onKey = (event) => {
          if (event.key === 'Escape') closePanel()
        }
        const onBlur = () => closePanel()
        const onVisibility = () => {
          if (document.visibilityState === 'hidden') closePanel()
        }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey)
        window.addEventListener('blur', onBlur)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey)
          window.removeEventListener('blur', onBlur)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [open, closePanel])

      // 编辑 / 添加时聚焦输入框
      React.useEffect(() => {
        if (editing >= 0 && editInputRef.current) editInputRef.current.focus()
      }, [editing])

      React.useEffect(() => {
        if (!adding) return
        if (addInputRef.current) addInputRef.current.focus()
        if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
      }, [adding])

      /** 把短语插入到当前光标处；首次失焦导致版本冲突时静默重试。 */
      const append = React.useCallback((text) => {
        const actions = props.inputActions
        if (!actions || typeof actions.insertText !== 'function') {
          setError(t('error.noInput'))
          return
        }
        const finish = () => {
          setOpen(false)
          setEditing(-1)
          setAdding(false)
          setError('')
          if (sendNow && typeof actions.submit === 'function') {
            window.setTimeout(() => {
              try {
                actions.submit()
              } catch {
                /* 发送失败由输入框自己提示 */
              }
            }, 30)
          }
        }
        const attempt = (tries) => {
          if (typeof actions.captureInsertion === 'function') {
            if (actions.insertText(text, actions.captureInsertion())) {
              finish()
              return
            }
          }
          // 回退：没有被截获的选区时，插到草稿末尾。
          const base = typeof draft === 'string' ? draft : ''
          if (actions.insertText(text, {
            start: base.length,
            end: base.length,
            draftRev: typeof draftRev === 'number' ? draftRev : 0,
          })) {
            finish()
            return
          }
          if (tries < 3) {
            window.setTimeout(() => attempt(tries + 1), 40)
            return
          }
          setError(t('error.conflict'))
        }
        attempt(0)
      }, [props.inputActions, draft, draftRev, sendNow, t])

      const save = React.useCallback(async (next, done) => {
        setBusy(true)
        setError('')
        try {
          const value = await requestJson(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ version: 1, items: next }),
          })
          setItems(Array.isArray(value.items) ? value.items : [])
          done()
        } catch (reason) {
          setError(messageOf(reason) || t('error.save'))
        } finally {
          setBusy(false)
        }
      }, [t])

      React.useEffect(() => {
        itemsRef.current = items
      }, [items])

      /** 按住手柄立即进入拖动排序。 */
      const startDrag = React.useCallback((event, index) => {
        if (event.button !== undefined && event.button !== 0) return
        if (busy) return
        if (batchMode) return
        if (query.trim() !== '') return
        event.preventDefault()
        event.stopPropagation()
        dragIndexRef.current = index
        setDragIndex(index)
        dragOrder.current = (Array.isArray(itemsRef.current) ? itemsRef.current : []).map((item) => item.id).join('|')
        setError('')
      }, [busy, batchMode, query])

      const dragging = dragIndex >= 0

      // 拖动排序：按住手柄跟随指针实时重排，松手保存新顺序。
      React.useEffect(() => {
        if (!dragging) return undefined
        let frame = 0
        let lastY = 0
        const applyMove = (clientY) => {
          const panel = panelRef.current
          if (!panel) return
          const rows = Array.from(panel.querySelectorAll('[data-qp-row]'))
          if (rows.length === 0) return
          let target = rows.length - 1
          for (let i = 0; i < rows.length; i += 1) {
            const rect = rows[i].getBoundingClientRect()
            if (clientY < rect.top + rect.height / 2) {
              target = i
              break
            }
          }
          const from = dragIndexRef.current
          if (target === from) return
          dragIndexRef.current = target
          setDragIndex(target)
          setItems((prev) => {
            if (!Array.isArray(prev)) return prev
            const next = prev.slice()
            const [moved] = next.splice(from, 1)
            next.splice(target, 0, moved)
            return next
          })
        }
        const onMove = (event) => {
          event.preventDefault()
          lastY = event.clientY
          if (frame !== 0) return
          frame = window.requestAnimationFrame(() => {
            frame = 0
            applyMove(lastY)
          })
        }
        const onUp = () => {
          const index = dragIndexRef.current
          dragIndexRef.current = -1
          setDragIndex(-1)
          const next = itemsRef.current
          if (index < 0 || !Array.isArray(next) || next.length === 0) return
          const order = next.map((item) => item.id).join('|')
          if (order !== dragOrder.current) save(next, () => {})
        }
        window.addEventListener('pointermove', onMove, { capture: true, passive: false })
        window.addEventListener('pointerup', onUp, true)
        window.addEventListener('pointercancel', onUp, true)
        return () => {
          if (frame !== 0) window.cancelAnimationFrame(frame)
          window.removeEventListener('pointermove', onMove, true)
          window.removeEventListener('pointerup', onUp, true)
          window.removeEventListener('pointercancel', onUp, true)
        }
      }, [dragging, save])

      const startEdit = (index, text) => {
        setAdding(false)
        setAddText('')
        setEditing(index)
        setEditText(text)
        setError('')
      }

      const cancelEdit = () => {
        setEditing(-1)
        setEditText('')
        setError('')
      }

      const commitEdit = () => {
        if (!Array.isArray(items)) return
        const text = editText.trim()
        const next = items
          .map((item, index) => (index === editing ? { ...item, text } : item))
          .filter((item) => item.text !== '')
        save(next, () => {
          setEditing(-1)
          setEditText('')
        })
      }

      const deleteItem = (index) => {
        if (!Array.isArray(items)) return
        const next = items.filter((_, i) => i !== index)
        save(next, () => {
          setEditing(-1)
          setEditText('')
        })
      }

      const enterBatch = () => {
        setBatchMode(true)
        setSelected(new Set())
        setConfirmDelete(false)
        setEditing(-1)
        setAdding(false)
        setError('')
      }

      const exitBatch = () => {
        setBatchMode(false)
        setSelected(new Set())
        setConfirmDelete(false)
      }

      const toggleSelect = (id) => {
        setSelected((prev) => {
          const next = new Set(prev)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      const selectAllVisible = () => {
        setSelected((prev) => {
          const next = new Set(prev)
          const allSelected = visibleEntries.length > 0 && visibleEntries.every(({ item }) => next.has(item.id))
          for (const { item } of visibleEntries) {
            if (allSelected) next.delete(item.id)
            else next.add(item.id)
          }
          return next
        })
      }

      const deleteSelected = () => {
        if (!Array.isArray(items) || selected.size === 0 || busy) return
        if (!confirmDelete) {
          setConfirmDelete(true)
          window.setTimeout(() => setConfirmDelete(false), 3000)
          return
        }
        const next = items.filter((item) => !selected.has(item.id))
        save(next, () => {
          setSelected(new Set())
          setConfirmDelete(false)
          if (next.length === 0) setBatchMode(false)
        })
      }

      const moveSelected = (direction) => {
        if (!Array.isArray(items) || selected.size === 0 || busy) return
        const next = items.slice()
        if (direction < 0) {
          for (let i = 1; i < next.length; i += 1) {
            if (selected.has(next[i].id) && !selected.has(next[i - 1].id)) {
              const swap = next[i - 1]
              next[i - 1] = next[i]
              next[i] = swap
            }
          }
        } else {
          for (let i = next.length - 2; i >= 0; i -= 1) {
            if (selected.has(next[i].id) && !selected.has(next[i + 1].id)) {
              const swap = next[i + 1]
              next[i + 1] = next[i]
              next[i] = swap
            }
          }
        }
        save(next, () => {})
      }

      const startAdd = () => {
        setEditing(-1)
        setEditText('')
        setAdding(true)
        setAddText('')
        setError('')
      }

      const cancelAdd = () => {
        setAdding(false)
        setAddText('')
        setError('')
      }

      const commitAdd = () => {
        if (!Array.isArray(items)) return
        const text = addText.trim()
        if (text === '') return
        if (items.length >= MAX_ITEMS) {
          setError(t('error.limit'))
          return
        }
        const next = [...items, { id: newId(), text }]
        save(next, () => {
          setAdding(false)
          setAddText('')
        })
      }

      const count = Array.isArray(items) ? items.length : 0
      const normalizedQuery = query.trim().toLowerCase()
      const visibleEntries = Array.isArray(items)
        ? items
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => normalizedQuery === '' || item.text.toLowerCase().includes(normalizedQuery))
        : []

      const renderRow = (item, index) => {
        if (editing === index) {
          return h('tr', { key: item.id, className: 'qp-editor' },
            h('td', { colSpan: 3 },
              h('div', { className: 'qp-editbox' },
                h('input', {
                  ref: editInputRef,
                  className: 'qp-input',
                  value: editText,
                  maxLength: MAX_TEXT,
                  'aria-label': t('edit'),
                  onChange: (event) => setEditText(event.target.value),
                  onBlur: (event) => {
                    const next = event.relatedTarget
                    if (next && panelRef.current && panelRef.current.contains(next)) return
                    setEditing(-1)
                    setEditText('')
                  },
                  onKeyDown: (event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      commitEdit()
                    } else if (event.key === 'Escape') {
                      event.preventDefault()
                      cancelEdit()
                    }
                  },
                }),
                h('button', { type: 'button', className: 'qp-btn-delete', disabled: busy, onMouseDown: (event) => event.preventDefault(), onClick: () => deleteItem(index) }, t('delete')),
                h('button', { type: 'button', className: 'qp-btn-save', disabled: busy, onMouseDown: (event) => event.preventDefault(), onClick: commitEdit }, t('save')),
                h('button', { type: 'button', className: 'qp-btn-cancel', disabled: busy, onMouseDown: (event) => event.preventDefault(), onClick: cancelEdit }, t('cancel')),
              )))
        }
        const selectedRow = selected.has(item.id)
        return h('tr', {
          key: item.id,
          className: `qp-row${dragIndex === index ? ' qp-row-dragging' : ''}${batchMode && selectedRow ? ' qp-row-selected' : ''}`,
          'data-qp-row': '',
          onPointerDown: () => {
            rowPointerDown.current = true
          },
          onClick: () => {
            if (batchMode) {
              toggleSelect(item.id)
              return
            }
            if (!rowPointerDown.current) return
            rowPointerDown.current = false
            append(item.text)
          },
        },
        h('td', { className: 'qp-drag' },
          batchMode
            ? h('button', {
                type: 'button',
                className: `qp-check${selectedRow ? ' qp-check-on' : ''}`,
                role: 'checkbox',
                'aria-checked': selectedRow,
                'aria-label': t('batch.select'),
                onClick: (event) => {
                  event.stopPropagation()
                  toggleSelect(item.id)
                },
              }, selectedRow ? checkIcon() : null)
            : h('button', {
                type: 'button',
                className: 'qp-handle',
                disabled: query.trim() !== '',
                'aria-label': t('drag'),
                title: t('drag'),
                onPointerDown: (event) => startDrag(event, index),
                onClick: (event) => event.stopPropagation(),
              }, dragIcon())),
        h('td', { className: 'qp-cell' },
          h('span', { className: 'qp-text', title: item.text }, item.text)),
        batchMode
          ? null
          : h('td', { className: 'qp-op' },
              h('button', {
                type: 'button',
                className: 'qp-edit',
                title: t('edit'),
                'aria-label': t('edit'),
                onClick: (event) => {
                  event.stopPropagation()
                  startEdit(index, item.text)
                },
              }, pencil())))
      }

      const panel = open && anchor !== null ? h('div', {
        ref: panelRef,
        className: 'qp-pop',
        role: 'dialog',
        'aria-label': t('title'),
        'data-qp-dragging': dragIndex >= 0 ? '' : undefined,
        style: {
          right: anchor.right,
          bottom: anchor.bottom,
          width: anchor.width,
        },
      },
      h('div', { className: 'qp-head' },
        batchMode
          ? h(React.Fragment, null,
              h('div', { className: 'qp-batch-title' }, t('batch.selected', { n: selected.size })),
              h('div', { className: 'qp-batch-actions' },
                h('button', { type: 'button', className: 'qp-batch-btn', onClick: selectAllVisible }, t('batch.selectAll')),
                h('button', {
                  type: 'button',
                  className: 'qp-batch-btn qp-batch-icon',
                  disabled: selected.size === 0,
                  'aria-label': t('batch.up'),
                  onClick: () => moveSelected(-1),
                }, arrowIcon(-1)),
                h('button', {
                  type: 'button',
                  className: 'qp-batch-btn qp-batch-icon',
                  disabled: selected.size === 0,
                  'aria-label': t('batch.down'),
                  onClick: () => moveSelected(1),
                }, arrowIcon(1)),
                h('button', {
                  type: 'button',
                  className: 'qp-batch-btn qp-batch-danger',
                  disabled: selected.size === 0,
                  onClick: deleteSelected,
                }, confirmDelete ? t('batch.confirm') : t('batch.delete')),
                h('button', { type: 'button', className: 'qp-batch-btn qp-batch-primary', onClick: exitBatch }, t('batch.done'))))
          : h(React.Fragment, null,
              h('div', { className: 'qp-title' },
                lightning(17),
                h('span', null, t('title')),
                h('span', { className: 'qp-count' }, '·', ' ', String(count), ' / ', String(MAX_ITEMS))),
              h('div', { className: 'qp-search' },
                h('input', {
                  className: 'qp-search-input',
                  value: query,
                  placeholder: t('search.placeholder'),
                  'aria-label': t('search.placeholder'),
                  onChange: (event) => setQuery(event.target.value),
                })),
              h('div', { className: 'qp-head-actions' },
                h('button', {
                  type: 'button',
                  className: 'qp-add-icon',
                  disabled: busy || adding || count >= MAX_ITEMS,
                  title: t('add'),
                  'aria-label': t('add'),
                  onClick: startAdd,
                }, plusIcon()),
                h('button', { type: 'button', className: 'qp-manage', onClick: enterBatch }, t('batch.manage'))))),
      h('div', { className: 'qp-body', ref: bodyRef },
        items === null
          ? h('div', { className: 'qp-empty' }, t('loading'))
          : h(React.Fragment, null,
              items.length === 0 && !adding
                ? h('div', { className: 'qp-empty' },
                    h('div', { className: 'qp-empty-text' }, t('empty')),
                    h('button', {
                      type: 'button',
                      className: 'qp-empty-add',
                      onClick: startAdd,
                    }, `+ ${t('add')}`))
                : null,
              items.length > 0 && visibleEntries.length === 0
                ? h('div', { className: 'qp-empty' }, t('search.empty'))
                : null,
              visibleEntries.length > 0
                ? h('table', { className: 'qp-table' },
                    h('tbody', null, visibleEntries.map(({ item, index }) => renderRow(item, index))))
                : null,
              adding
                ? h('div', { className: 'qp-editbox qp-editbox-add' },
                    h('input', {
                      ref: addInputRef,
                      className: 'qp-input',
                      value: addText,
                      maxLength: MAX_TEXT,
                      placeholder: t('edit.placeholder'),
                      'aria-label': t('add'),
                      onChange: (event) => setAddText(event.target.value),
                      onKeyDown: (event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          commitAdd()
                        } else if (event.key === 'Escape') {
                          event.preventDefault()
                          cancelAdd()
                        }
                      },
                    }),
                    h('button', { type: 'button', className: 'qp-btn-save', disabled: busy, onMouseDown: (event) => event.preventDefault(), onClick: commitAdd }, t('save')),
                    h('button', { type: 'button', className: 'qp-btn-cancel', disabled: busy, onMouseDown: (event) => event.preventDefault(), onClick: cancelAdd }, t('cancel')))
                : null)),
      h('div', { className: 'qp-foot' },
        h('div', { className: 'qp-toggle' },
          h('span', null, t('sendNow')),
          h('button', {
            type: 'button',
            className: `qp-switch${sendNow ? ' qp-switch-on' : ''}`,
            role: 'switch',
            'aria-checked': sendNow,
            'aria-label': t('sendNow'),
            onClick: () => setSendNow((value) => {
              const next = !value
              try {
                window.localStorage.setItem('quick-phrases.send-now', next ? '1' : '0')
              } catch {
                /* 忽略 */
              }
              return next
            }),
          }, h('span', { className: 'qp-switch-knob' }))),
        h('div', { className: error !== '' ? 'qp-foot-note qp-error' : 'qp-foot-note' }, error !== '' ? error : t('sendNowHint'))),
      ) : null

      return h(React.Fragment, null,
        h('span', { className: 'qp-wrap' },
          h('button', {
            ref: btnRef,
            type: 'button',
            className: `qp-trigger${open ? ' qp-trigger-open' : ''}`,
            'aria-label': t('trigger.aria'),
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            onMouseDown: (event) => event.preventDefault(),
            onClick: toggle,
          }, lightning(20)),
          h('span', { className: 'qp-tip', role: 'tooltip' }, t('trigger.tip'))),
        panel)
    }

    function Guarded(props) {
      return h(Boundary, null, h(QuickPhrasesButton, props))
    }

    // ------------------------------------------------------------ 样式

    const CSS = `
.qp-wrap { position: relative; display: inline-flex; align-items: center; flex: none; }
.qp-trigger {
  display: grid; place-items: center;
  width: 30px; height: 30px; padding: 0; border: 0; border-radius: 9px;
  background: transparent; color: var(--dsw-alias-label-secondary, #b4bac3);
  cursor: pointer;
}
.qp-trigger:hover, .qp-trigger-open {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.07));
  color: var(--dsw-alias-label-primary, #e8eaee);
}
.qp-tip {
  position: absolute; left: 50%; bottom: calc(100% + 6px);
  transform: translateX(-50%);
  padding: 5px 9px; border-radius: 7px; white-space: nowrap;
  background: var(--dsw-alias-bg-layer-2, #35363a);
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.09));
  color: var(--dsw-alias-label-secondary, #cfd3d6);
  font-size: 12px; line-height: 16px;
  box-shadow: 0 8px 20px rgba(0,0,0,.35);
  opacity: 0; visibility: hidden; pointer-events: none;
  transition: opacity .08s ease; z-index: 30;
}
.qp-wrap:hover .qp-tip { opacity: 1; visibility: visible; }
.qp-pop {
  position: fixed; z-index: 1400; box-sizing: border-box;
  display: flex; flex-direction: column;
  max-height: min(60vh, 600px);
  padding: 12px 12px 10px;
  background: var(--dsw-alias-bg-layer-2, #35363a);
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.09));
  border-radius: 14px;
  box-shadow: 0 18px 44px rgba(0,0,0,.5), 0 1px 0 rgba(255,255,255,.04) inset;
  color: var(--dsw-alias-label-primary, #e8eaee);
  font-family: var(--dsw-font-family, inherit);
  font-size: 13px;
}
.qp-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 0 4px 9px; }
.qp-head-actions { flex: none; display: flex; align-items: center; gap: 6px; }
.qp-manage {
  flex: none; height: 28px; padding: 0 10px; border-radius: 7px;
  border: 1px solid rgba(128, 134, 144, .5);
  border-color: color-mix(in srgb, var(--dsw-alias-label-secondary, #8b93a1) 65%, transparent);
  background: transparent;
  color: var(--dsw-alias-label-primary, #f9fafb);
  font: inherit; font-size: 12px; cursor: pointer;
  transition: background-color .12s ease, color .12s ease, border-color .12s ease;
}
.qp-manage:active:not(:disabled) { transform: scale(.94); filter: brightness(.88); }
.qp-manage:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.07));
  border-color: var(--dsw-alias-border-l2, rgba(255,255,255,.32));
  color: var(--dsw-alias-label-primary, #e8eaee);
}
.qp-add-icon {
  flex: none; width: 28px; height: 28px; padding: 0; border-radius: 7px;
  border: 1px solid transparent;
  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(255,255,255,.14));
  color: var(--dsw-alias-label-primary, #f9fafb);
  font: inherit; font-size: 19px; line-height: 1; cursor: pointer;
  display: inline-grid; place-items: center;
  transition: background-color .12s ease, color .12s ease;
}
.qp-add-icon:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(255,255,255,.22));
}
.qp-add-icon:active:not(:disabled) { transform: scale(.94); filter: brightness(.88); }
.qp-add-icon:disabled { opacity: .4; cursor: default; }
.qp-batch-title { flex: none; font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary, #e8eaee); white-space: nowrap; }
.qp-batch-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-left: auto; }
.qp-batch-btn {
  height: 28px; padding: 0 10px; border-radius: 7px;
  border: 1px solid rgba(128, 134, 144, .5);
  border-color: color-mix(in srgb, var(--dsw-alias-label-secondary, #8b93a1) 65%, transparent);
  background: transparent;
  color: var(--dsw-alias-label-primary, #f9fafb);
  font: inherit; font-size: 12px; cursor: pointer;
  transition: background-color .12s ease, color .12s ease, border-color .12s ease, transform .1s ease, filter .12s ease;
}
.qp-batch-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.07));
  border-color: var(--dsw-alias-border-l2, rgba(255,255,255,.32));
  color: var(--dsw-alias-label-primary, #e8eaee);
}
.qp-batch-btn:active:not(:disabled) { transform: scale(.94); filter: brightness(.88); }
.qp-batch-btn:disabled { opacity: .4; cursor: default; }
.qp-batch-icon { width: 28px; padding: 0; display: inline-grid; place-items: center; }
.qp-batch-danger {
  color: var(--dsw-alias-state-error-primary, #f25a5a);
  border-color: rgba(242, 90, 90, .65);
}
.qp-batch-danger:hover:not(:disabled) {
  background: var(--dsw-alias-state-error-primary, #f25a5a);
  border-color: transparent;
  color: #fff;
}
.qp-batch-primary {
  color: var(--dsw-alias-state-business-primary, #679EFE);
  border-color: rgba(103, 158, 254, .65);
}
.qp-batch-primary:hover:not(:disabled) {
  background: var(--dsw-alias-state-business-primary, #679EFE);
  border-color: transparent;
  color: #fff;
}
.qp-check {
  width: 16px; height: 16px; padding: 0; border-radius: 4px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.25));
  background: transparent; color: #fff;
  display: inline-grid; place-items: center; cursor: pointer;
  transition: background-color .12s ease, border-color .12s ease;
}
.qp-check-on { background: var(--dsw-alias-state-business-primary, #679EFE); border-color: transparent; }
.qp-row-selected td.qp-cell { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.05)); border-radius: 8px; }
.qp-title { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; }
.qp-title svg { color: currentColor; opacity: .8; }
.qp-count { font-size: 11.5px; font-weight: 400; color: var(--dsw-alias-label-primary, #f9fafb); font-variant-numeric: tabular-nums; letter-spacing: .2px; }
.qp-search { flex: 1 1 auto; min-width: 50px; padding: 0; }
.qp-search-input {
  width: 100%; box-sizing: border-box; height: 28px; padding: 0 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.2));
  border-radius: 7px;
  background: var(--dsw-alias-bg-base, #1b1b1d);
  color: var(--dsw-alias-label-primary, #e8eaee);
  font: inherit; font-size: 12px; outline: none;
}
.qp-search-input::placeholder { color: var(--dsw-alias-label-secondary, #b8bec7); }
.qp-search-input:focus { border-color: var(--dsw-alias-state-business-primary, #679EFE); }
.qp-body {
  flex: 1 1 auto; min-height: 0;
  overflow-y: auto; overflow-x: hidden;
  margin: 0 -2px; padding: 0 2px;
}
.qp-body::-webkit-scrollbar { width: 8px; }
.qp-body::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-bg-l2, rgba(255,255,255,.18));
  border-radius: 4px;
}
.qp-body::-webkit-scrollbar-track { background: transparent; }
.qp-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 2px; }
.qp-table td { position: relative; padding: 0; vertical-align: middle; border-bottom: 0; }
.qp-row td::after, .qp-editor td::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 1px;
  background: var(--dsw-alias-border-l2, rgba(255,255,255,.14));
}
.qp-row td.qp-drag::after { display: none; }
.qp-table tbody tr:last-child td::after { display: none; }
.qp-row { cursor: pointer; user-select: none; touch-action: pan-y; }
.qp-row-dragging td:not(.qp-op) { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.09)); }
.qp-row-dragging { cursor: grabbing; }
.qp-row:hover td.qp-cell { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.035)); border-radius: 8px; }
.qp-pop[data-qp-dragging] .qp-row:not(.qp-row-dragging):hover td.qp-cell { background: transparent; }
.qp-row:has(.qp-handle:hover) td:not(.qp-drag),
.qp-row:has(.qp-edit:hover) td:not(.qp-op) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.035));
  border-radius: 8px;
}
.qp-drag { width: 30px; padding: 0; text-align: center; vertical-align: middle; }
.qp-cell { display: flex; align-items: center; min-width: 0; height: 32px; padding: 0 4px 0 0; font-size: 13px; line-height: 32px; }
.qp-handle {
  flex: none; display: inline-grid; place-items: center;
  width: 24px; height: 32px; padding: 0;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary, #9aa3b0);
  cursor: grab; touch-action: none; opacity: .65;
  transition: background-color .15s ease, color .15s ease, transform .12s ease, opacity .15s ease;
}
.qp-handle:hover:not(:disabled) { opacity: 1; }
.qp-handle:disabled { opacity: .3; cursor: default; }
.qp-handle svg { transition: transform .15s ease; }
.qp-handle:active { transform: scale(.9); }
.qp-handle:hover svg { transform: scale(1.08); }
.qp-handle:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); color: var(--dsw-alias-label-secondary, #cfd3d6); }
.qp-row-dragging .qp-handle { cursor: grabbing; transform: scale(1.1); }
.qp-row-dragging .qp-handle svg { transform: scale(1.15); }
.qp-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qp-op { width: 38px; min-width: 38px; white-space: nowrap; text-align: right; padding-right: 4px; }
.qp-edit {
  display: inline-grid; place-items: center; width: 32px; height: 32px;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary, #aab2bf); cursor: pointer;
}
.qp-edit:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.09));
  color: var(--dsw-alias-state-business-primary, #679EFE);
}
.qp-editor td { padding: 2px 8px; }
.qp-editbox { display: flex; align-items: center; gap: 6px; }
.qp-editor .qp-editbox { flex: 1; min-width: 0; }
.qp-editbox-add { margin-top: 6px; padding: 0 0 2px; }
.qp-input {
  flex: 1; min-width: 0; box-sizing: border-box; height: 28px; padding: 0 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.12));
  border-radius: 7px;
  background: var(--dsw-alias-bg-base, #1b1b1d);
  color: var(--dsw-alias-label-primary, #e8eaee);
  font: inherit; font-size: 13px; outline: none;
}
.qp-input:focus { border-color: var(--dsw-alias-state-business-primary, #679EFE); }
.qp-btn-save, .qp-btn-cancel, .qp-btn-delete {
  flex: none; box-sizing: border-box; height: 28px; padding: 0 10px; border-radius: 7px;
  font: inherit; font-size: 12px; cursor: pointer;
  transition: background-color .12s ease, color .12s ease, filter .12s ease, transform .1s ease;
}
.qp-btn-save:hover:not(:disabled) { filter: brightness(1.08); }
.qp-btn-cancel:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.08)); }
.qp-btn-save:active:not(:disabled),
.qp-btn-cancel:active:not(:disabled),
.qp-btn-delete:active:not(:disabled) {
  transform: scale(.94);
  filter: brightness(.88);
}
.qp-btn-save {
  border: 1px solid rgba(103, 158, 254, .65);
  background: transparent;
  color: var(--dsw-alias-state-business-primary, #679EFE);
}
.qp-btn-save:hover:not(:disabled) {
  background: var(--dsw-alias-state-business-primary, #679EFE);
  border-color: transparent;
  color: #fff;
}
.qp-btn-cancel {
  border: 1px solid rgba(128, 134, 144, .5);
  border-color: color-mix(in srgb, var(--dsw-alias-label-secondary, #8b93a1) 65%, transparent);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #cfd3d6);
}
.qp-btn-delete {
  border: 1px solid rgba(242, 90, 90, .65);
  background: transparent;
  color: var(--dsw-alias-state-error-primary, #f25a5a);
}
.qp-btn-delete:hover:not(:disabled) {
  background: var(--dsw-alias-state-error-primary, #f25a5a);
  border-color: transparent;
  color: #fff;
}
.qp-btn-save:disabled, .qp-btn-cancel:disabled { opacity: .5; cursor: default; }
.qp-empty {
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  padding: 18px 8px; font-size: 12.5px;
  color: var(--dsw-alias-label-tertiary, #8b93a1); text-align: center;
}
.qp-empty-add {
  height: 30px; padding: 0 14px; border-radius: 8px;
  border: 1px dashed var(--dsw-alias-border-l2, rgba(255,255,255,.17));
  background: transparent; color: var(--dsw-alias-label-secondary, #9aa3b0);
  font: inherit; font-size: 12px; cursor: pointer;
  transition: border-color .12s ease, background-color .12s ease;
}
.qp-empty-add:hover { border-style: solid; background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,.05)); }
.qp-empty-add:active { transform: scale(.94); filter: brightness(.88); }
.qp-toggle {
  display: flex; align-items: center; gap: 6px;
  font-size: 11.5px; color: var(--dsw-alias-label-primary, #f9fafb);
  white-space: nowrap;
}
.qp-switch {
  position: relative; width: 34px; height: 20px; padding: 0;
  border: 0; border-radius: 999px;
  background: var(--dsw-alias-border-l2, rgba(255,255,255,.22));
  cursor: pointer; transition: background .12s ease;
}
.qp-switch-on { background: var(--dsw-alias-state-business-primary, #679EFE); }
.qp-switch-knob {
  position: absolute; top: 2px; left: 2px;
  width: 16px; height: 16px; border-radius: 50%;
  background: #fff; transition: transform .12s ease;
}
.qp-switch-on .qp-switch-knob { transform: translateX(14px); }
.qp-foot {
  flex: none;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 4px 0; font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #7d8794);
}
.qp-foot-note { flex: 1; min-width: 0; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-secondary, #b8bec7); }
.qp-hint { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.qp-error { color: var(--dsw-alias-state-error-primary, #f25a5a); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`

    function injectStyle() {
      try {
        const el = document.createElement('style')
        el.dataset.quickPhrases = ''
        el.textContent = CSS
        document.head.appendChild(el)
        return () => {
          try {
            el.remove()
          } catch {
            /* 忽略 */
          }
        }
      } catch {
        return () => {}
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        try {
          if (ctx.locale && typeof ctx.locale.register === 'function') {
            ctx.effect(() => ctx.locale.register(NS, DICT))
            if (typeof ctx.locale.bind === 'function') boundT = ctx.locale.bind(NS)
          }
        } catch {
          /* 语言服务不可用时用中文兜底 */
        }
        ctx.effect(() => injectStyle())
        ctx.slots.inject(SLOT, () =>
          ctx.slots.register({ name: SLOT, id: 'quick-phrases-trigger', order: 30, locale: NS }, Guarded))
      },
    }
  },
})
