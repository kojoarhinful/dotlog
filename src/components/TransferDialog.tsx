import { useEffect, useMemo, useState } from 'react'
import { Download, Loader2, Upload, X } from 'lucide-react'
import { descendantsOf, flattenBranches } from '../lib/branches'
import { messageOf } from '../lib/errors'
import { useStore, type Filter } from '../lib/store'
import {
  exportHtml,
  exportJson,
  parseImportFile,
  selectCommits,
  type ExportFormat,
  type ImportResult,
} from '../lib/transfer'
import { normalizeUrl } from '../lib/url'

const SCOPES: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All commits' },
  { id: 'unread', label: 'Unreviewed' },
  { id: 'read', label: 'Reviewed' },
  { id: 'stashed', label: 'Stashed' },
]

export function TransferDialog() {
  const mode = useStore((s) => s.transfer)
  const bookmarks = useStore((s) => s.bookmarks)
  const branches = useStore((s) => s.branches)
  const filter = useStore((s) => s.filter)
  const branch = useStore((s) => s.branch)
  const close = useStore((s) => s.closeTransfer)
  const importCommits = useStore((s) => s.importCommits)

  const [scope, setScope] = useState<Filter>(filter)
  const [picked, setPicked] = useState<Set<string>>(() =>
    branch
      ? descendantsOf(branches, branch)
      : new Set(branches.map((item) => item.id)),
  )
  const [unfiled, setUnfiled] = useState(true)
  const [format, setFormat] = useState<ExportFormat>('html')

  const [file, setFile] = useState<File | null>(null)
  const [parsed, setParsed] = useState<ImportResult | null>(null)
  const [makeBranches, setMakeBranches] = useState(true)
  const [fetchIcons, setFetchIcons] = useState(false)
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const flat = useMemo(() => flattenBranches(branches), [branches])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of branches) {
      map.set(
        item.id,
        selectCommits(bookmarks, {
          filter: scope,
          branchIds: descendantsOf(branches, item.id),
          includeUnfiled: false,
        }).length,
      )
    }
    return map
  }, [bookmarks, branches, scope])

  const unfiledCount = useMemo(
    () =>
      selectCommits(bookmarks, {
        filter: scope,
        branchIds: new Set(),
        includeUnfiled: true,
      }).length,
    [bookmarks, scope],
  )

  const shown = flat.filter(({ branch: item }) => (counts.get(item.id) ?? 0) > 0)

  const chosen = useMemo(
    () =>
      selectCommits(bookmarks, {
        filter: scope,
        branchIds: picked,
        includeUnfiled: unfiled,
      }),
    [bookmarks, scope, picked, unfiled],
  )

  const missingIcons = useMemo(() => {
    if (!parsed) return 0
    const seen = new Set(bookmarks.map((item) => item.url))
    let count = 0

    for (const item of parsed.commits) {
      const url = normalizeUrl(item.url)
      if (!url || seen.has(url)) continue
      seen.add(url)
      if (!item.favicon) count++
    }

    return count
  }, [parsed, bookmarks])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [close])

  if (!mode) return null

  const toggle = (id: string) => {
    const ids = descendantsOf(branches, id)
    setPicked((current) => {
      const next = new Set(current)
      const on = !current.has(id)
      for (const item of ids) {
        if (on) next.add(item)
        else next.delete(item)
      }
      return next
    })
  }

  const clone = () => {
    const list = branches.filter(
      (item) => picked.has(item.id) && (counts.get(item.id) ?? 0) > 0,
    )
    const content =
      format === 'json' ? exportJson(chosen, list) : exportHtml(chosen, list)
    const type = format === 'json' ? 'application/json' : 'text/html'
    const url = URL.createObjectURL(new Blob([content], { type }))
    const link = document.createElement('a')
    link.href = url
    link.download = `dotlog-${new Date().toISOString().slice(0, 10)}.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    close()
  }

  const read = async (next: File) => {
    setFile(next)
    setParsed(null)
    setFetchIcons(false)
    setError('')
    try {
      const result = parseImportFile(await next.text(), next.name)
      if (!result.commits.length) throw new Error('No bookmarks found in that file.')
      setParsed(result)
    } catch (problem) {
      setError(
        problem instanceof SyntaxError
          ? 'That file is not valid JSON.'
          : messageOf(problem, 'Could not read that file.'),
      )
    }
  }

  const push = async () => {
    if (!parsed) return
    setBusy(true)
    setError('')
    try {
      await importCommits({
        ...parsed,
        flattenTo: makeBranches ? undefined : target || null,
        fetchIcons,
      })
    } catch (problem) {
      setError(messageOf(problem, 'Could not push those commits.'))
      setBusy(false)
    }
  }

  return (
    <div
      className="layer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="dialog">
        <header className="dialog-head">
          <div>
            <h2>{mode === 'clone' ? 'Clone commits' : 'Push commits'}</h2>
            <p>
              {mode === 'clone'
                ? 'Save a copy of the log as a file.'
                : 'Bring links in from a browser or a dotlog backup.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={close}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        {mode === 'clone' ? (
          <>
            <div className="transfer-section">
              <span className="transfer-label">Commits</span>
              <div className="transfer-scopes">
                {SCOPES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={scope === item.id ? 'act' : undefined}
                    onClick={() => setScope(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="transfer-section">
              <span className="transfer-label">Branches</span>
              <div className="transfer-branches">
                {shown.length === 0 && unfiledCount === 0 ? (
                  <p className="transfer-empty">No commits match.</p>
                ) : (
                  shown.map(({ branch: item, depth }) => (
                    <label
                      key={item.id}
                      className="transfer-branch"
                      style={{ paddingLeft: 6 + depth * 14 }}
                    >
                      <input
                        type="checkbox"
                        checked={picked.has(item.id)}
                        onChange={() => toggle(item.id)}
                      />
                      <span className="hash">#</span>
                      <span>{item.name}</span>
                      <span className="transfer-count">
                        {counts.get(item.id)}
                      </span>
                    </label>
                  ))
                )}
                {unfiledCount > 0 && (
                  <label className="transfer-branch">
                    <input
                      type="checkbox"
                      checked={unfiled}
                      onChange={() => setUnfiled((value) => !value)}
                    />
                    <span>Unfiled commits</span>
                    <span className="transfer-count">{unfiledCount}</span>
                  </label>
                )}
              </div>
            </div>

            <div className="transfer-section">
              <span className="transfer-label">Format</span>
              <div className="transfer-formats">
                <button
                  type="button"
                  className={format === 'html' ? 'act' : undefined}
                  onClick={() => setFormat('html')}
                >
                  HTML
                </button>
                <button
                  type="button"
                  className={format === 'json' ? 'act' : undefined}
                  onClick={() => setFormat('json')}
                >
                  JSON
                </button>
              </div>
              <p className="field-hint">
                {format === 'html'
                  ? 'Opens in any browser.'
                  : 'Keeps read state and descriptions.'}
              </p>
            </div>

            <footer className="dialog-foot">
              <button type="button" className="ghost" onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={!chosen.length}
                onClick={clone}
              >
                <Download size={15} />
                Clone {chosen.length}
              </button>
            </footer>
          </>
        ) : (
          <>
            <label
              className="transfer-drop"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                const next = event.dataTransfer.files?.[0]
                if (next) void read(next)
              }}
            >
              <Upload size={18} />
              <span>{file ? file.name : 'Choose a file'}</span>
              <span className="field-hint">HTML or JSON</span>
              <input
                type="file"
                accept=".html,.htm,.json,text/html,application/json"
                onChange={(event) => {
                  const next = event.target.files?.[0]
                  event.target.value = ''
                  if (next) void read(next)
                }}
              />
            </label>

            {parsed && (
              <>
                <div className="transfer-summary">
                  <span>
                    <strong>{parsed.commits.length}</strong> links
                  </span>
                  <span>
                    <strong>{parsed.branches.length}</strong> branches
                  </span>
                </div>

                {parsed.branches.length > 0 && (
                  <label className="transfer-check">
                    <input
                      type="checkbox"
                      checked={makeBranches}
                      onChange={() => setMakeBranches((value) => !value)}
                    />
                    Use folders as branches
                  </label>
                )}

                {!makeBranches && (
                  <div className="field">
                    <label htmlFor="push-target">Put them in</label>
                    <select
                      id="push-target"
                      className="transfer-select"
                      value={target}
                      onChange={(event) => setTarget(event.target.value)}
                    >
                      <option value="">No branch</option>
                      {branches.map((item) => (
                        <option key={item.id} value={item.id}>
                          #{item.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {missingIcons > 0 && (
                  <label className="transfer-check transfer-icons">
                    <input
                      type="checkbox"
                      checked={fetchIcons}
                      onChange={() => setFetchIcons((value) => !value)}
                    />
                    Fetch missing icons
                    <span className="transfer-count">{missingIcons}</span>
                  </label>
                )}

                {fetchIcons && (
                  <p className="field-hint transfer-hint">
                    Large imports may stop at the link limit.
                  </p>
                )}
              </>
            )}

            {error && <p className="field-error">{error}</p>}

            <footer className="dialog-foot">
              <button type="button" className="ghost" onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                disabled={!parsed || busy}
                onClick={() => void push()}
              >
                {busy ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <Upload size={15} />
                )}
                {busy ? 'Pushing' : 'Push commits'}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
