import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addEdge,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Copy,
  Download,
  FolderOpen,
  Play,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { api } from '../../services/api'
import { useToastStore } from '../../stores/useToastStore'
import type {
  LabDeviceData,
  LabEdge,
  LabNode,
  SavedTopology,
  SimulationStatusResponse,
} from '../../types/api'
import { DeviceNode } from './canvas/DeviceNode'
import { DEVICE_CATALOG, makeDeviceData, type DeviceTemplate } from './devices/deviceCatalog'
import { STARTER_TEMPLATES } from './topology/starterTemplates'

const nodeTypes = { anovexDevice: DeviceNode }

const CATEGORY_LABELS: Record<string, string> = {
  infrastructure: 'Network Infrastructure',
  end_device: 'End Devices',
  security: 'Security Devices',
  simulation: 'Simulation Nodes (In-App)',
}

function VirtualLabWorkspace() {
  const navigate = useNavigate()
  const toast = useToastStore((s) => s.push)
  const reactFlow = useReactFlow()

  const initial = STARTER_TEMPLATES[5] // Security Monitoring Lab
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<LabDeviceData>>(
    initial.nodes as Node<LabDeviceData>[],
  )
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges as Edge[])

  const [topologyId, setTopologyId] = useState<string | null>(null)
  const [topologyName, setTopologyName] = useState<string>('Security Monitoring Lab')
  const [topologyDesc, setTopologyDesc] = useState<string>(initial.description)
  const [savedList, setSavedList] = useState<SavedTopology[]>([])

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)

  const [past, setPast] = useState<{ nodes: Node<LabDeviceData>[]; edges: Edge[] }[]>([])
  const [future, setFuture] = useState<{ nodes: Node<LabDeviceData>[]; edges: Edge[] }[]>([])

  const [simScenario, setSimScenario] = useState<
    'normal' | 'udp_flood' | 'syn_flood' | 'http_flood' | 'dns_amplification' | 'custom_anomaly'
  >('udp_flood')
  const [simSourceId, setSimSourceId] = useState<string>(initial.nodes[0]?.id ?? '')
  const [simDestId, setSimDestId] = useState<string>(
    initial.nodes[initial.nodes.length - 1]?.id ?? '',
  )
  const [simRunning, setSimRunning] = useState(false)
  const [lastSim, setLastSim] = useState<SimulationStatusResponse | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const refreshSaved = useCallback(async () => {
    try {
      const res = await api.listTopologies()
      setSavedList(res.items)
    } catch {
      // backend may be offline
    }
  }, [])

  useEffect(() => {
    refreshSaved()
  }, [refreshSaved])

  const pushHistory = useCallback(() => {
    setPast((p) => [...p.slice(-19), { nodes: structuredClone(nodes), edges: structuredClone(edges) }])
    setFuture([])
  }, [nodes, edges])

  const handleUndo = () => {
    if (past.length === 0) return
    const prev = past[past.length - 1]
    setFuture((f) => [...f, { nodes: structuredClone(nodes), edges: structuredClone(edges) }])
    setPast((p) => p.slice(0, -1))
    setNodes(prev.nodes)
    setEdges(prev.edges)
  }

  const handleRedo = () => {
    if (future.length === 0) return
    const next = future[future.length - 1]
    setPast((p) => [...p, { nodes: structuredClone(nodes), edges: structuredClone(edges) }])
    setFuture((f) => f.slice(0, -1))
    setNodes(next.nodes)
    setEdges(next.edges)
  }

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target || connection.source === connection.target) {
        toast('error', 'Self-links are not allowed.')
        return
      }
      pushHistory()
      const newEdge: Edge = {
        ...connection,
        id: `link-${Date.now()}`,
        label: '1 Gbps',
        data: { status: 'active', speed: '1 Gbps' },
      }
      setEdges((eds) => addEdge(newEdge, eds))
    },
    [pushHistory, setEdges, toast],
  )

  const addDeviceAt = useCallback(
    (tmpl: DeviceTemplate, position: { x: number; y: number }) => {
      pushHistory()
      const idx = nodes.length + 1
      const newNode: Node<LabDeviceData> = {
        id: `${tmpl.deviceType}-${Date.now().toString(36)}`,
        type: 'anovexDevice',
        position,
        data: makeDeviceData(tmpl, idx),
      }
      setNodes((nds) => [...nds, newNode])
      setSelectedNodeId(newNode.id)
      setSelectedEdgeId(null)
    },
    [nodes.length, pushHistory, setNodes],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const raw = e.dataTransfer.getData('application/anovex-device')
      if (!raw) return
      const tmpl = DEVICE_CATALOG.find((d) => d.deviceType === raw)
      if (!tmpl) return
      const pos = reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      addDeviceAt(tmpl, pos)
    },
    [addDeviceAt, reactFlow],
  )

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  )
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  )

  const updateSelectedNodeData = (patch: Partial<LabDeviceData>) => {
    if (!selectedNodeId) return
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
    )
  }

  const updateSelectedEdgeData = (patch: { status?: 'active' | 'disabled'; speed?: string }) => {
    if (!selectedEdgeId) return
    setEdges((eds) =>
      eds.map((e) => {
        if (e.id !== selectedEdgeId) return e
        const nextData = { ...(e.data ?? { status: 'active', speed: '1 Gbps' }), ...patch }
        return {
          ...e,
          label: nextData.speed,
          style:
            nextData.status === 'disabled'
              ? { stroke: '#475569', strokeDasharray: '5 5' }
              : undefined,
          data: nextData,
        }
      }),
    )
  }

  const handleDeleteSelected = () => {
    if (selectedNodeId) {
      pushHistory()
      setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId))
      setEdges((eds) => eds.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId))
      setSelectedNodeId(null)
    } else if (selectedEdgeId) {
      pushHistory()
      setEdges((eds) => eds.filter((e) => e.id !== selectedEdgeId))
      setSelectedEdgeId(null)
    }
  }

  const handleDuplicateSelected = () => {
    if (!selectedNode) return
    pushHistory()
    const copy: Node<LabDeviceData> = {
      ...structuredClone(selectedNode),
      id: `${selectedNode.data.deviceType}-${Date.now().toString(36)}`,
      position: { x: selectedNode.position.x + 40, y: selectedNode.position.y + 40 },
      data: { ...selectedNode.data, name: `${selectedNode.data.name} Copy` },
    }
    setNodes((nds) => [...nds, copy])
    setSelectedNodeId(copy.id)
  }

  const handleClear = () => {
    if (nodes.length === 0) return
    if (!window.confirm('Clear all devices and links from the workspace?')) return
    pushHistory()
    setNodes([])
    setEdges([])
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
  }

  const handleSaveTopology = async (): Promise<SavedTopology | null> => {
    try {
      const payload = {
        name: topologyName.trim() || 'Untitled Topology',
        description: topologyDesc,
        nodes,
        edges,
      }
      const saved = topologyId
        ? await api.updateTopology(topologyId, payload)
        : await api.createTopology(payload)
      setTopologyId(saved.topology_id)
      await refreshSaved()
      toast('success', `Topology "${saved.name}" saved to backend.`)
      return saved
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Failed to save topology')
      return null
    }
  }

  const loadTemplate = (tplId: string) => {
    const tpl = STARTER_TEMPLATES.find((t) => t.id === tplId)
    if (!tpl) return
    pushHistory()
    setTopologyId(null)
    setTopologyName(tpl.name)
    setTopologyDesc(tpl.description)
    setNodes(structuredClone(tpl.nodes) as Node<LabDeviceData>[])
    setEdges(structuredClone(tpl.edges) as Edge[])
    setSimSourceId(tpl.nodes[0]?.id ?? '')
    setSimDestId(tpl.nodes[tpl.nodes.length - 1]?.id ?? '')
    toast('info', `Loaded template "${tpl.name}".`)
  }

  const loadSavedTopology = (tid: string) => {
    const found = savedList.find((t) => t.topology_id === tid)
    if (!found) return
    pushHistory()
    setTopologyId(found.topology_id)
    setTopologyName(found.name)
    setTopologyDesc(found.description)
    setNodes(found.nodes as Node<LabDeviceData>[])
    setEdges(found.edges as Edge[])
    setSimSourceId(found.nodes[0]?.id ?? '')
    setSimDestId(found.nodes[found.nodes.length - 1]?.id ?? '')
    toast('info', `Loaded saved topology "${found.name}".`)
  }

  const handleImportJson = async (file: File | null) => {
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as {
        name?: string
        description?: string
        nodes?: LabNode[]
        edges?: LabEdge[]
      }
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
        throw new Error('Invalid topology JSON: missing nodes or edges array.')
      }
      const imported = await api.importTopology({
        name: parsed.name ?? file.name.replace(/\.json$/i, ''),
        description: parsed.description ?? 'Imported topology',
        nodes: parsed.nodes,
        edges: parsed.edges,
      })
      setTopologyId(imported.topology_id)
      setTopologyName(imported.name)
      setTopologyDesc(imported.description)
      setNodes(imported.nodes as Node<LabDeviceData>[])
      setEdges(imported.edges as Edge[])
      await refreshSaved()
      toast('success', `Imported "${imported.name}" successfully.`)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Failed to import topology JSON')
    }
  }

  const handleLaunchLabSimulation = async () => {
    if (nodes.length < 2) {
      toast('error', 'Add at least 2 connected devices before simulating.')
      return
    }
    setSimRunning(true)
    try {
      const saved = await handleSaveTopology()
      if (!saved) return
      const src = simSourceId || nodes[0].id
      const dst = simDestId || nodes[nodes.length - 1].id
      const sim = await api.startSimulation({
        scenario: simScenario,
        mode: 'batch',
        flow_count: 40,
        rate_per_sec: 40,
        intensity: 1.0,
        seed: 42,
        topology_id: saved.topology_id,
        source_device_id: src,
        destination_device_id: dst,
      })

      const hasAnomaly = sim.anomalous_count > 0
      const pathSet = new Set(sim.path)
      setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          data: {
            ...n.data,
            alertStatus: pathSet.has(n.id) && hasAnomaly ? 'anomaly' : 'normal',
          },
        })),
      )
      setEdges((eds) =>
        eds.map((e) => {
          const onPath = pathSet.has(e.source) && pathSet.has(e.target)
          return {
            ...e,
            animated: onPath,
            style: onPath
              ? { stroke: hasAnomaly ? '#EF4444' : '#10B981', strokeWidth: 2.5 }
              : undefined,
          }
        }),
      )
      setLastSim(sim)
      setSelectedNodeId(null)
      setSelectedEdgeId(null)
      toast(
        hasAnomaly ? 'error' : 'success',
        `Simulation ${sim.simulation_id}: ${sim.anomalous_count}/${sim.total_flows} flows flagged anomalous along path (${sim.path.length} hops).`,
      )
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Simulation failed')
    } finally {
      setSimRunning(false)
    }
  }

  return (
    <div className="flex h-[calc(100vh-112px)] flex-col gap-3">
      {/* Top Lab Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B1221] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={topologyName}
            onChange={(e) => setTopologyName(e.target.value)}
            className="w-48 rounded-lg border border-slate-800 bg-[#060B14] px-2.5 py-1.5 text-xs font-semibold text-slate-100 outline-none focus:border-sky-500"
            aria-label="Topology name"
          />

          <select
            onChange={(e) => e.target.value && loadTemplate(e.target.value)}
            defaultValue=""
            className="rounded-lg border border-slate-800 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="" disabled>
              Starter Templates...
            </option>
            {STARTER_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            onChange={(e) => e.target.value && loadSavedTopology(e.target.value)}
            value={topologyId ?? ''}
            className="rounded-lg border border-slate-800 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="" disabled>
              Saved Topologies ({savedList.length})
            </option>
            {savedList.map((t) => (
              <option key={t.topology_id} value={t.topology_id}>
                {t.name} ({t.device_count}d)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSaveTopology}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={past.length === 0}
            className="rounded-lg border border-slate-800 bg-[#111A2E] p-1.5 text-slate-300 disabled:opacity-40"
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            className="rounded-lg border border-slate-800 bg-[#111A2E] p-1.5 text-slate-300 disabled:opacity-40"
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          {(selectedNode || selectedEdge) && (
            <>
              {selectedNode && (
                <button
                  type="button"
                  onClick={handleDuplicateSelected}
                  className="rounded-lg border border-slate-800 bg-[#111A2E] p-1.5 text-slate-300 hover:border-sky-500"
                  title="Duplicate device"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-1.5 text-rose-300"
                title="Delete selected"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleClear}
            className="rounded-lg border border-slate-800 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-rose-500/50"
          >
            Clear
          </button>

          {topologyId && (
            <a
              href={api.topologyExportUrl(topologyId)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-sky-500"
            >
              <Download className="h-3.5 w-3.5" /> JSON
            </a>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-sky-500"
          >
            <Upload className="h-3.5 w-3.5" /> Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => handleImportJson(e.target.files?.[0] ?? null)}
          />
        </div>

        {/* Inline Lab Simulation Trigger */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={simSourceId}
            onChange={(e) => setSimSourceId(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#060B14] px-2 py-1.5 text-xs text-slate-200"
            title="Source Device"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                Src: {n.data.name}
              </option>
            ))}
          </select>
          <select
            value={simDestId}
            onChange={(e) => setSimDestId(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#060B14] px-2 py-1.5 text-xs text-slate-200"
            title="Destination Device"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                Dst: {n.data.name}
              </option>
            ))}
          </select>
          <select
            value={simScenario}
            onChange={(e) => setSimScenario(e.target.value as typeof simScenario)}
            className="rounded-lg border border-slate-800 bg-[#060B14] px-2 py-1.5 text-xs text-slate-200"
          >
            <option value="normal">Normal Traffic</option>
            <option value="udp_flood">UDP Flood</option>
            <option value="syn_flood">TCP SYN Flood</option>
            <option value="http_flood">HTTP Flood</option>
            <option value="dns_amplification">DNS Amplification</option>
            <option value="custom_anomaly">Custom Anomaly</option>
          </select>
          <button
            type="button"
            onClick={handleLaunchLabSimulation}
            disabled={simRunning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" /> {simRunning ? 'Simulating...' : 'Simulate Path'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/simulation-center')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500"
          >
            <FolderOpen className="h-3.5 w-3.5" /> Sim Center
          </button>
        </div>
      </div>

      {/* Main 3-Pane Lab Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Device Palette */}
        <div className="overflow-y-auto rounded-xl border border-slate-800 bg-[#0B1221] p-3 lg:col-span-2">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Device Palette
          </p>
          <p className="mb-3 text-[11px] text-slate-500">
            Drag onto canvas or click + to add.
          </p>
          <div className="space-y-4">
            {(['infrastructure', 'end_device', 'security', 'simulation'] as const).map((cat) => (
              <div key={cat}>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                  {CATEGORY_LABELS[cat]}
                </p>
                <div className="space-y-1">
                  {DEVICE_CATALOG.filter((d) => d.category === cat).map((tmpl) => (
                    <div
                      key={tmpl.deviceType}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/anovex-device', tmpl.deviceType)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      className="flex cursor-grab items-center justify-between rounded-lg border border-slate-800 bg-[#111A2E]/70 px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500/50"
                    >
                      <span className="truncate">{tmpl.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          addDeviceAt(tmpl, {
                            x: 180 + (nodes.length % 5) * 60,
                            y: 120 + (nodes.length % 4) * 55,
                          })
                        }
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-sky-400"
                        title={`Add ${tmpl.label}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* React Flow Canvas */}
        <div
          className="relative min-h-[420px] overflow-hidden rounded-xl border border-slate-800 bg-[#060B14] lg:col-span-7"
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
          }}
          onDrop={onDrop}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => {
              setSelectedNodeId(node.id)
              setSelectedEdgeId(null)
            }}
            onEdgeClick={(_, edge) => {
              setSelectedEdgeId(edge.id)
              setSelectedNodeId(null)
            }}
            onPaneClick={() => {
              setSelectedNodeId(null)
              setSelectedEdgeId(null)
            }}
            fitView
          >
            <Background color="#1E293B" gap={20} />
            <Controls />
            <MiniMap
              nodeColor="#38BDF8"
              maskColor="rgba(6, 11, 20, 0.75)"
              style={{ backgroundColor: '#0B1221' }}
            />
          </ReactFlow>
        </div>

        {/* Contextual Properties Panel */}
        <div className="overflow-y-auto rounded-xl border border-slate-800 bg-[#0B1221] p-4 lg:col-span-3">
          {selectedNode ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="font-semibold text-slate-100">Device Properties</h3>
                <span className="rounded bg-[#111A2E] px-2 py-0.5 font-mono text-[10px] text-sky-400">
                  {selectedNode.data.deviceType}
                </span>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-400">Device Name</span>
                <input
                  type="text"
                  value={selectedNode.data.name}
                  onChange={(e) => updateSelectedNodeData({ name: e.target.value })}
                  className="w-full rounded border border-slate-800 bg-[#060B14] px-2.5 py-1.5 text-slate-100"
                />
              </label>

              <label className="flex items-center justify-between rounded border border-slate-800 bg-[#060B14] px-2.5 py-2">
                <span className="text-slate-300">Device Status</span>
                <input
                  type="checkbox"
                  checked={selectedNode.data.enabled}
                  onChange={(e) => updateSelectedNodeData({ enabled: e.target.checked })}
                  className="accent-sky-500"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">IP Address</span>
                <input
                  type="text"
                  value={selectedNode.data.ip}
                  onChange={(e) => updateSelectedNodeData({ ip: e.target.value })}
                  className="w-full rounded border border-slate-800 bg-[#060B14] px-2.5 py-1.5 font-mono text-slate-100"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">MAC Address</span>
                <input
                  type="text"
                  value={selectedNode.data.mac}
                  onChange={(e) => updateSelectedNodeData({ mac: e.target.value })}
                  className="w-full rounded border border-slate-800 bg-[#060B14] px-2.5 py-1.5 font-mono text-slate-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-slate-400">Subnet</span>
                  <input
                    type="text"
                    value={selectedNode.data.subnet}
                    onChange={(e) => updateSelectedNodeData({ subnet: e.target.value })}
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1 font-mono text-slate-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-400">VLAN ID</span>
                  <input
                    type="text"
                    value={selectedNode.data.vlan}
                    onChange={(e) => updateSelectedNodeData({ vlan: e.target.value })}
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1 font-mono text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-slate-400">Interface</span>
                  <input
                    type="text"
                    value={selectedNode.data.interfaceName}
                    onChange={(e) => updateSelectedNodeData({ interfaceName: e.target.value })}
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1 font-mono text-slate-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-400">Link Speed</span>
                  <select
                    value={selectedNode.data.linkSpeed}
                    onChange={(e) => updateSelectedNodeData({ linkSpeed: e.target.value })}
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1 text-slate-100"
                  >
                    <option value="100 Mbps">100 Mbps</option>
                    <option value="1 Gbps">1 Gbps</option>
                    <option value="10 Gbps">10 Gbps</option>
                  </select>
                </label>
              </div>

              {selectedNode.data.firewallPolicy && (
                <label className="block space-y-1">
                  <span className="text-slate-400">Simulated Firewall Policy</span>
                  <select
                    value={selectedNode.data.firewallPolicy}
                    onChange={(e) =>
                      updateSelectedNodeData({
                        firewallPolicy: e.target.value as 'allow' | 'deny',
                      })
                    }
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1.5 text-slate-100"
                  >
                    <option value="allow">Allow (Monitor &amp; Log)</option>
                    <option value="deny">Deny Anomalous Sources</option>
                  </select>
                </label>
              )}

              {selectedNode.data.serverRole && (
                <label className="block space-y-1">
                  <span className="text-slate-400">Server Role</span>
                  <input
                    type="text"
                    value={selectedNode.data.serverRole}
                    onChange={(e) => updateSelectedNodeData({ serverRole: e.target.value })}
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2.5 py-1.5 text-slate-100"
                  />
                </label>
              )}

              {selectedNode.data.idsEngine && (
                <label className="block space-y-1">
                  <span className="text-slate-400">IDS Inspection Engine</span>
                  <input
                    type="text"
                    value={selectedNode.data.idsEngine}
                    onChange={(e) => updateSelectedNodeData({ idsEngine: e.target.value })}
                    className="w-full rounded border border-slate-800 bg-[#060B14] px-2.5 py-1.5 text-slate-100"
                  />
                </label>
              )}
            </div>
          ) : selectedEdge ? (
            <div className="space-y-3 text-xs">
              <h3 className="border-b border-slate-800 pb-2 font-semibold text-slate-100">
                Link Properties
              </h3>
              <p className="text-slate-400">
                Source: <span className="font-mono text-slate-200">{selectedEdge.source}</span>
              </p>
              <p className="text-slate-400">
                Target: <span className="font-mono text-slate-200">{selectedEdge.target}</span>
              </p>
              <label className="block space-y-1">
                <span className="text-slate-400">Link Speed</span>
                <select
                  value={(selectedEdge.data?.speed as string) ?? '1 Gbps'}
                  onChange={(e) => updateSelectedEdgeData({ speed: e.target.value })}
                  className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1.5 text-slate-100"
                >
                  <option value="100 Mbps">100 Mbps</option>
                  <option value="1 Gbps">1 Gbps</option>
                  <option value="10 Gbps">10 Gbps</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Link Status</span>
                <select
                  value={(selectedEdge.data?.status as string) ?? 'active'}
                  onChange={(e) =>
                    updateSelectedEdgeData({ status: e.target.value as 'active' | 'disabled' })
                  }
                  className="w-full rounded border border-slate-800 bg-[#060B14] px-2 py-1.5 text-slate-100"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="space-y-3 text-xs text-slate-400">
              <h3 className="border-b border-slate-800 pb-2 font-semibold text-slate-100">
                {lastSim ? 'Last Simulation Telemetry' : 'Workspace Inspector'}
              </h3>
              {lastSim ? (
                <div className="space-y-3">
                  <div
                    className={`rounded-lg border p-3 ${
                      lastSim.anomalous_count > 0
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    }`}
                  >
                    <p className="font-semibold">
                      {lastSim.anomalous_count > 0
                        ? `Anomaly Detected (${lastSim.anomalous_count}/${lastSim.total_flows})`
                        : `Normal Traffic (${lastSim.normal_count}/${lastSim.total_flows})`}
                    </p>
                    <p className="mt-1 font-mono text-[11px]">
                      Scenario: {lastSim.scenario} · Avg Score: {lastSim.avg_anomaly_score} · Max:{' '}
                      {lastSim.max_anomaly_score}
                    </p>
                    {lastSim.sample_attack_family && lastSim.anomalous_count > 0 && (
                      <p className="mt-1 text-[11px] text-amber-300">
                        Stage-2 Class: {lastSim.sample_attack_family}
                      </p>
                    )}
                    {lastSim.path.length > 0 && (
                      <p className="mt-1 font-mono text-[10px] text-slate-300">
                        Path: {lastSim.path.join(' → ')}
                      </p>
                    )}
                  </div>

                  {lastSim.sample_explanations && lastSim.sample_explanations.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                        Why Flagged (Feature Deviations)
                      </p>
                      {lastSim.sample_explanations.map((exp) => (
                        <p
                          key={exp.feature}
                          className="rounded border border-slate-800 bg-[#060B14] px-2.5 py-1.5 text-[11px] text-slate-300"
                        >
                          {exp.observation}
                        </p>
                      ))}
                    </div>
                  )}

                  {lastSim.sample_features && Object.keys(lastSim.sample_features).length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                        Sample Transmitted Flow Values
                      </p>
                      <div className="max-h-60 overflow-auto rounded-lg border border-slate-800 bg-[#060B14]">
                        <table className="w-full text-left font-mono text-[10px]">
                          <tbody>
                            {Object.entries(lastSim.sample_features).map(([k, v]) => (
                              <tr key={k} className="border-b border-slate-800/50">
                                <td className="px-2 py-1 text-slate-400">{k}</td>
                                <td className="px-2 py-1 text-right text-slate-200">
                                  {Number(v).toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <p>
                    Select any device or link on the canvas to configure its properties, or click{' '}
                    <strong className="text-emerald-400">Simulate Path</strong> to inspect live flow
                    values and anomaly explanations here.
                  </p>
                  <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
                    <p className="font-semibold text-slate-300">Safe Software Simulation</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      All devices, links, and traffic scenarios run strictly inside the ANOVEX
                      software simulation engine. No OS firewall rules or external packets are
                      generated.
                    </p>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function VirtualLabPage() {
  return (
    <ReactFlowProvider>
      <VirtualLabWorkspace />
    </ReactFlowProvider>
  )
}
