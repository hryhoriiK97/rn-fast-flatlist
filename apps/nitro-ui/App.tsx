import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createListDataSource, List, Text, View, type ListRenderers } from 'nitro-ui-renderer'

// Benchmark workloads, mirrored one to one in RNTester's BenchPlayground.js.
// Each step sets state, and the step's time runs from just before that state update
// until React's layout effect, which NitroUI runs after it applied native frames.

type Phase = { scenario: string; phase: string; cycle: number; key: number }

const FEED_ROWS = 32
const SMALL_DEPTH = 4 // (4^5 - 1) / 3 = 341 views
const LARGE_DEPTH = 6 // (4^7 - 1) / 3 = 5,461 views

// 'bench' runs every workload. The other modes loop one operation for profiling builds.
const MODE: string = 'list'
// 'list' with VAR_ROWS = true is the variable-height feed.
const VAR_ROWS = false
// Trivial rows (same in RNTester's listmin): one fixed-height colored View.
const MIN_ROWS = false
type Scenario = { name: string; phases: string[]; warmup: number; measured: number; gap: number }
const ALL_SCENARIOS: Record<string, Scenario[]> = {
  bench: [
    { name: 'feed', phases: ['mount', 'updateOne', 'updateAll', 'remove'], warmup: 6, measured: 24, gap: 500 },
    { name: 'tree341', phases: ['mount', 'updateLeaf', 'resize', 'remove'], warmup: 6, measured: 24, gap: 500 },
    { name: 'tree5461', phases: ['mount', 'updateLeaf', 'remove'], warmup: 2, measured: 6, gap: 5000 },
    { name: 'tree5461memo', phases: ['mount', 'updateLeaf', 'remove'], warmup: 2, measured: 6, gap: 5000 },
    { name: 'tree5461color', phases: ['mount', 'updateLeaf', 'remove'], warmup: 2, measured: 6, gap: 5000 },
  ],
  benchMemo: [{ name: 'tree5461memo', phases: ['mount', 'updateLeaf', 'remove'], warmup: 2, measured: 6, gap: 5000 }],
  // After the first step, every step updates every row.
  profFeedUpdate: [{ name: 'feed', phases: ['mount', 'updateAll'], warmup: 0, measured: 1000, gap: 200 }],
  // After the first step, every step changes one leaf of the memoized large tree.
  profLeafMemo: [{ name: 'tree5461memo', phases: ['mount', 'updateLeaf'], warmup: 0, measured: 1000, gap: 700 }],
  profLeafColor: [{ name: 'tree5461color', phases: ['mount', 'updateLeaf'], warmup: 0, measured: 1000, gap: 700 }],
  profLeaf: [{ name: 'tree5461', phases: ['mount', 'updateLeaf'], warmup: 0, measured: 1000, gap: 1000 }],
  profMount: [{ name: 'tree341', phases: ['mount', 'remove'], warmup: 0, measured: 1000, gap: 500 }],
  // One row update per second, for energy measurements (same as RNTester's energyFeed1s).
  energyFeed1s: [{ name: 'feed', phases: ['updateOne', 'mount'], warmup: 0, measured: 1000, gap: 1000 }],
}
const SCENARIOS = ALL_SCENARIOS[MODE] ?? []

const COLORS = ['#e8d5c4', '#c4d8e8', '#d4e8c4', '#e8c4d8']

function FeedRow({ index, titleVersion, likes }: { index: number; titleVersion: number; likes: number }) {
  return (
    <View
      layout={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1 }}
      style={{ background: 'white' }}
    >
      <View layout={{ width: 40, height: 40 }} style={{ cornerRadius: 20, background: COLORS[index % 4] }} />
      <View layout={{ flex: 1, marginLeft: 12 }}>
        <Text fontSize={16} fontWeight="bold">{`Row ${index} title ${titleVersion}`}</Text>
        <Text fontSize={14} numberOfLines={2} color={0x444444ff}>
          {`Body of row ${index}: a couple of words that wrap onto a second line on most phones.`}
        </Text>
        <View layout={{ flexDirection: 'row', marginTop: 6 }}>
          <Text fontSize={12} color={0x888888ff}>{`${likes} likes`}</Text>
          <Text fontSize={12} color={0x888888ff} layout={{ marginLeft: 12 }}>{`${index + 1}h`}</Text>
        </View>
      </View>
    </View>
  )
}

function Feed({ phase }: { phase: string }) {
  if (phase === 'remove') return null
  const rows = []
  for (let i = 0; i < FEED_ROWS; i++) {
    const titleVersion = phase === 'updateOne' && i === 0 ? 1 : 0
    const likes = phase === 'updateAll' ? i * 3 + 1 : i * 3
    rows.push(<FeedRow key={i} index={i} titleVersion={titleVersion} likes={likes} />)
  }
  return <View>{rows}</View>
}

function TreeNode({ depth, path, wideLeaf }: { depth: number; path: string; wideLeaf: string }) {
  if (depth === 0) {
    return (
      <View
        layout={{ width: path === wideLeaf ? 6 : 3, height: 3 }}
        style={{ background: COLORS[path.length % 4] }}
      />
    )
  }
  const children = []
  for (let i = 0; i < 4; i++) {
    children.push(<TreeNode key={i} depth={depth - 1} path={path + i} wideLeaf={wideLeaf} />)
  }
  return (
    <View layout={{ flexDirection: depth % 2 === 0 ? 'row' : 'column', padding: 1 }}>
      {children}
    </View>
  )
}

function Tree({ depth, phase }: { depth: number; phase: string }) {
  if (phase === 'remove') return null
  const lastLeaf = '3'.repeat(depth)
  const wideLeaf = phase === 'updateLeaf' ? lastLeaf : ''
  return (
    <View layout={{ padding: phase === 'resize' ? 4 : 1 }}>
      <TreeNode depth={depth} path="" wideLeaf={wideLeaf} />
    </View>
  )
}

// Same tree, but memoized: a node only re-renders when the widened leaf is in its subtree.
// The inner function has its own name so that the recursion below uses the memoized component.
const MemoTreeNode = memo(function MemoTreeNodeRender({ depth, path, wideLeaf, colorOnly }: { depth: number; path: string; wideLeaf: string; colorOnly?: boolean }) {
  if (depth === 0) {
    return (
      <View
        layout={{ width: path === wideLeaf && !colorOnly ? 6 : 3, height: 3 }}
        style={{ background: path === wideLeaf && colorOnly ? 'red' : COLORS[path.length % 4] }}
      />
    )
  }
  const children = []
  for (let i = 0; i < 4; i++) {
    const childPath = path + i
    children.push(
      <MemoTreeNode key={i} depth={depth - 1} path={childPath} wideLeaf={wideLeaf.startsWith(childPath) ? wideLeaf : ''} colorOnly={colorOnly} />,
    )
  }
  return (
    <View layout={{ flexDirection: depth % 2 === 0 ? 'row' : 'column', padding: 1 }}>
      {children}
    </View>
  )
})

function MemoTree({ depth, phase, colorOnly }: { depth: number; phase: string; colorOnly?: boolean }) {
  if (phase === 'remove') return null
  const wideLeaf = phase === 'updateLeaf' ? '3'.repeat(depth) : ''
  return (
    <View layout={{ padding: 1 }}>
      <MemoTreeNode depth={depth} path="" wideLeaf={wideLeaf} colorOnly={colorOnly} />
    </View>
  )
}

function steps(): Phase[] {
  const out: Phase[] = []
  let key = 0
  for (const s of SCENARIOS) {
    for (let c = 0; c < s.warmup + s.measured; c++) {
      for (const p of s.phases) out.push({ scenario: s.name, phase: p, cycle: c - s.warmup, key: key++ })
    }
  }
  return out
}

const STEPS = steps()

// Variable-height row (same in RNTester): 1-4 body lines and a 120 dp image box on every third row.
const VAR_WORDS = 'a couple of words that wrap onto more lines depending on the row so heights vary across the feed'
function VarRow({ index }: { index: number }) {
  const lines = 1 + ((index * 7) % 4)
  const body = `Row ${index}: ` + VAR_WORDS.repeat(lines).slice(0, 40 + lines * 45)
  return (
    <View layout={{ paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1 }} style={{ background: 'white' }}>
      <View layout={{ flexDirection: 'row' }}>
        <View layout={{ width: 40, height: 40 }} style={{ cornerRadius: 20, background: COLORS[index % 4] }} />
        <View layout={{ flex: 1, marginLeft: 12 }}>
          <Text fontSize={16} fontWeight="bold">{`Author ${index}`}</Text>
          <Text fontSize={14} color={0x444444ff}>{body}</Text>
        </View>
      </View>
      {index % 3 === 0 ? (
        <View layout={{ height: 120, marginTop: 8 }} style={{ cornerRadius: 8, background: COLORS[(index + 1) % 4] }} />
      ) : null}
    </View>
  )
}

// LIST BENCHMARK: the same 2,000-row feed as RNTester's 'listflat' and 'listflash' examples.
// The magenta background shows through wherever no row is drawn.
type ListRows = { row: number }
// Rows rendered (one per cell bind), logged every 2 s, to compare CPU per row rendered with RN.
let rowRenders = 0
const listRenderers: ListRenderers<ListRows> = {
  row: ({ item }) => renderRow(item.data),
}
function renderRow(index: number) {
  rowRenders++
  if (MIN_ROWS) return <View layout={{ height: 96, marginBottom: 1 }} style={{ background: COLORS[index % 4] }} />
  if (VAR_ROWS) return <VarRow index={index} />
  return <FeedRow index={index} titleVersion={0} likes={index * 3} />
}
function createListData() {
  const source = createListDataSource<ListRows>({ isContentEqualByType: { row: (a, b) => a.data === b.data } })
  source.replaceData(Array.from({ length: 2000 }, (_, i) => ({ type: 'row' as const, key: String(i), data: i })))
  return source
}
function ListBench() {
  const [data] = useState(createListData)
  useEffect(() => {
    console.log(`BENCH|list|nitro|mounted|${performance.now().toFixed(3)}`)
    const id = setInterval(() => console.log(`BENCH|nitrorows|${rowRenders}`), 2000)
    return () => clearInterval(id)
  }, [])
  return (
    <View layout={{ flex: 1, paddingTop: 40 }} style={{ background: '#f2f2f2' }}>
      <View layout={{ flex: 1 }} style={{ background: '#ff00ff' }}>
        <List dataSource={data} renderers={listRenderers} layout={{ flex: 1 }} />
      </View>
    </View>
  )
}

export function App() {
  if (MODE === 'list') return <ListBench />
  return <BenchApp />
}

function BenchApp() {
  const [index, setIndex] = useState(-1)
  const started = useRef(0)
  const ended = useRef(0)

  useLayoutEffect(() => {
    if (index >= 0) ended.current = performance.now()
  }, [index])

  useEffect(() => {
    const next = index + 1
    if (index >= 0) {
      const step = STEPS[index]
      if (step.cycle >= 0) {
        console.log(`BENCH|nitro|${step.scenario}|${step.phase}|${step.cycle}|${(ended.current - started.current).toFixed(3)}|${started.current.toFixed(3)}`)
      }
    }
    if (next >= STEPS.length) {
      console.log('BENCH|nitro|done')
      return
    }
    const gap = index < 0 ? 4000 : SCENARIOS.find((s) => s.name === STEPS[index].scenario)!.gap
    const id = setTimeout(() => {
      started.current = performance.now()
      setIndex(next)
    }, gap)
    return () => clearTimeout(id)
  }, [index])

  const step = index >= 0 ? STEPS[index] : undefined
  return (
    <View layout={{ flex: 1, paddingTop: 40 }} style={{ background: '#f2f2f2' }}>
      {step?.scenario === 'feed' ? <Feed phase={step.phase} /> : null}
      {step?.scenario === 'tree341' ? <Tree depth={SMALL_DEPTH} phase={step.phase} /> : null}
      {step?.scenario === 'tree5461' ? <Tree depth={LARGE_DEPTH} phase={step.phase} /> : null}
      {step?.scenario === 'tree5461memo' ? <MemoTree depth={LARGE_DEPTH} phase={step.phase} /> : null}
      {step?.scenario === 'tree5461color' ? <MemoTree depth={LARGE_DEPTH} phase={step.phase} colorOnly /> : null}
    </View>
  )
}
