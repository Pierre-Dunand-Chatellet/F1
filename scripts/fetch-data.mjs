import { writeFile } from 'node:fs/promises'

const SEASON = 2026
const VIEWBOX = 1000
const PADDING = 48

const CIRCUIT_KEYS = {
  albert_park: 10,
  shanghai: 49,
  suzuka: 46,
  miami: 151,
  villeneuve: 23,
  monaco: 22,
  catalunya: 15,
  red_bull_ring: 19,
  silverstone: 2,
  spa: 7,
  hungaroring: 4,
  zandvoort: 55,
  monza: 39,
  madring: 153,
  baku: 144,
  sepang: 12,
  marina_bay: 61,
  americas: 9,
  rodriguez: 65,
  interlagos: 14,
  vegas: 152,
  losail: 150,
  yas_marina: 70,
}

const FALLBACKS = {
  sepang: () => osmCircuit(284496),
  madring: () => openF1Circuit({ session: 11365, driver: 63, lap: 21, name: 'Madring' }),
}

async function getJSON(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'f1-site/1.0' } })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`)
  return res.json()
}

function rdp(points, tol) {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]

  while (stack.length) {
    const [first, last] = stack.pop()
    const [ax, ay] = points[first]
    const [bx, by] = points[last]
    const dx = bx - ax
    const dy = by - ay
    const norm = Math.hypot(dx, dy) || 1
    let worst = 0
    let worstAt = -1

    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i]
      const d = Math.abs(dy * px - dx * py + bx * ay - by * ax) / norm
      if (d > worst) {
        worst = d
        worstAt = i
      }
    }

    if (worst > tol && worstAt > 0) {
      keep[worstAt] = 1
      stack.push([first, worstAt], [worstAt, last])
    }
  }

  return points.filter((_, i) => keep[i])
}

export function simplify(points, tol) {
  if (points.length < 3) return points

  const [fx, fy] = points[0]
  const [lx, ly] = points[points.length - 1]
  if (Math.hypot(lx - fx, ly - fy) >= tol) return rdp(points, tol)

  let cut = 0
  let farthest = -1
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - fx, points[i][1] - fy)
    if (d > farthest) {
      farthest = d
      cut = i
    }
  }

  return [...rdp(points.slice(0, cut + 1), tol), ...rdp(points.slice(cut), tol).slice(1)]
}

export function toTrace(raw) {
  const rad = (raw.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const rotate = (x, y) => [x * cos - y * sin, x * sin + y * cos]

  const pts = raw.x.map((x, i) => rotate(x, raw.y[i]))
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)

  const span = Math.max(maxX - minX, maxY - minY)
  const scale = (VIEWBOX - PADDING * 2) / span
  const offX = PADDING + (VIEWBOX - PADDING * 2 - (maxX - minX) * scale) / 2
  const offY = PADDING + (VIEWBOX - PADDING * 2 - (maxY - minY) * scale) / 2
  const project = ([x, y]) => [
    round(offX + (x - minX) * scale),
    round(offY + (maxY - y) * scale),
  ]

  const shape = simplify(pts.map(project), 1.2)
  const path = shape.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.join(' ')}`).join('') + 'Z'

  const corners = raw.corners.map((c) => {
    const [x, y] = project(rotate(c.trackPosition.x, c.trackPosition.y))
    return { n: c.number, x, y }
  })

  return { name: raw.circuitName, path, corners, points: shape.length }
}

const round = (n) => Math.round(n * 10) / 10

async function openF1Circuit({ session, driver, lap, name }) {
  const [info] = await getJSON(
    `https://api.openf1.org/v1/laps?session_key=${session}&driver_number=${driver}&lap_number=${lap}`,
  )
  const from = new Date(info.date_start)
  const to = new Date(from.getTime() + info.lap_duration * 1000)
  const pos = await getJSON(
    `https://api.openf1.org/v1/location?session_key=${session}&driver_number=${driver}` +
      `&date>=${from.toISOString()}&date<=${to.toISOString()}`,
  )
  return { circuitName: name, rotation: 0, x: pos.map((p) => p.x), y: pos.map((p) => p.y), corners: [] }
}

const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1]

export function chainWays(ways) {
  const rest = ways.map((w) => [...w])
  const loop = rest.shift()

  while (rest.length) {
    const end = loop.at(-1)
    const i = rest.findIndex((w) => samePoint(w[0], end) || samePoint(w.at(-1), end))
    if (i < 0) throw new Error('Trace OSM discontinu : un segment ne se raccorde a aucun autre.')
    const [way] = rest.splice(i, 1)
    loop.push(...(samePoint(way[0], end) ? way : way.reverse()).slice(1))
  }

  return loop
}

async function osmCircuit(relationId) {
  const query = `[out:json][timeout:25];relation(${relationId});out geom;`
  let data
  for (let attempt = 1; !data; attempt++) {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'User-Agent': 'f1-site/1.0' },
      body: new URLSearchParams({ data: query }),
    })
    if (res.ok && res.headers.get('content-type')?.includes('json')) data = await res.json()
    else if (attempt === 3) throw new Error(`Overpass indisponible (${res.status}), relancer plus tard.`)
    else await new Promise((r) => setTimeout(r, 15_000))
  }
  const { members } = data.elements[0]

  const ways = members
    .filter((m) => m.type === 'way' && !m.role)
    .map((m) => m.geometry.map((g) => [g.lon, g.lat]))
  let loop = chainWays(ways)

  const start = members.find((m) => m.type === 'node' && m.role === 'start')
  if (start) {
    const dist = (p) => Math.hypot(p[0] - start.lon, p[1] - start.lat)
    const at = loop.reduce((best, p, i) => (dist(p) < dist(loop[best]) ? i : best), 0)
    loop = [...loop.slice(at), ...loop.slice(1, at + 1)]
  }

  const k = Math.cos((loop[0][1] * Math.PI) / 180)
  return {
    circuitName: data.elements[0].tags.name,
    rotation: 0,
    x: loop.map((p) => p[0] * k),
    y: loop.map((p) => p[1]),
    corners: [],
  }
}

async function main() {
  console.log(`Saison ${SEASON}\n`)

  const races = (await getJSON(`https://api.jolpi.ca/ergast/f1/${SEASON}/races/?format=json&limit=50`))
    .MRData.RaceTable.Races
  console.log(`  ${races.length} Grands Prix`)

  const unknown = races.map((r) => r.Circuit.circuitId).filter((id) => !(id in CIRCUIT_KEYS))
  if (unknown.length) {
    throw new Error(`Circuits sans circuit_key connu : ${unknown.join(', ')}.
Ajoute-les dans CIRCUIT_KEYS (cherche la cle sur api.openf1.org/v1/meetings?year=${SEASON}).`)
  }

  const traces = {}
  let missing = []
  for (const race of races) {
    const id = race.Circuit.circuitId
    const key = CIRCUIT_KEYS[id]
    const res = await fetch(`https://api.multiviewer.app/api/v1/circuits/${key}/${SEASON}`)
    if (!res.ok) {
      if (FALLBACKS[id]) traces[id] = toTrace(await FALLBACKS[id]())
      else missing.push(id)
      continue
    }
    traces[id] = toTrace(await res.json())
  }
  const totalPts = Object.values(traces).reduce((n, t) => n + t.points, 0)
  console.log(`  ${Object.keys(traces).length} traces recuperes, ${totalPts} points apres simplification`)
  if (missing.length) console.log(`  sans geometrie publiee : ${missing.join(', ')}`)

  const [driverStandings, constructorStandings, drivers] = await Promise.all([
    getJSON(`https://api.jolpi.ca/ergast/f1/${SEASON}/driverstandings/?format=json&limit=60`),
    getJSON(`https://api.jolpi.ca/ergast/f1/${SEASON}/constructorstandings/?format=json&limit=60`),
    getJSON('https://api.openf1.org/v1/drivers?meeting_key=latest'),
  ])

  const snapshot = {
    generatedAt: new Date().toISOString(),
    season: String(SEASON),
    races,
    driverStandings: driverStandings.MRData.StandingsTable.StandingsLists[0] ?? null,
    constructorStandings: constructorStandings.MRData.StandingsTable.StandingsLists[0] ?? null,
    drivers: [...new Map(drivers.map((d) => [d.driver_number, d])).values()],
  }
  console.log(`  ${snapshot.drivers.length} pilotes, classement arrete au round ${snapshot.driverStandings?.round}`)

  const banner = '// Genere par scripts/fetch-data.mjs — ne pas editer a la main.\n'

  for (const t of Object.values(traces)) delete t.points

  await writeFile(
    'src/data/circuits.generated.ts',
    `${banner}import type { CircuitTrace } from '../lib/types'\n\nexport const CIRCUIT_TRACES: Record<string, CircuitTrace> = ${JSON.stringify(traces)}\n`,
  )
  await writeFile(
    'src/data/season.snapshot.ts',
    `${banner}import type { SeasonSnapshot } from '../lib/types'\n\nexport const SEASON_SNAPSHOT = ${JSON.stringify(snapshot)} as unknown as SeasonSnapshot\n`,
  )
  console.log('\nEcrit : src/data/circuits.generated.ts, src/data/season.snapshot.ts')
}

if (import.meta.filename === process.argv[1]) await main()
