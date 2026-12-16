import { buildTeams, dedupeDrivers, nextRace, raceStart, splitDuration } from './calculs.js?v=20261216-1'
import { localise } from './libelles.js?v=20261216-1'

const SEASON = 2026
const JOLPICA = `https://api.jolpi.ca/ergast/f1/${SEASON}`
const OPENF1 = 'https://api.openf1.org/v1'

const version = new URL(import.meta.url).search
const dataUrl = (name) => new URL(`../data/${name}${version}`, import.meta.url)

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

async function getJSON(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.json()
}

async function fetchBackup() {
  const { races, constructorStandings, driverStandings, drivers } = await getJSON(dataUrl('saison.json'))
  return {
    races,
    teams: buildTeams(
      constructorStandings?.ConstructorStandings ?? [],
      driverStandings?.DriverStandings ?? [],
      drivers,
    ),
    round: driverStandings?.round ?? '',
  }
}

async function fetchLive() {
  const [races, constructors, drivers, openF1] = await Promise.all([
    getJSON(`${JOLPICA}/races/?format=json&limit=50`),
    getJSON(`${JOLPICA}/constructorstandings/?format=json&limit=60`),
    getJSON(`${JOLPICA}/driverstandings/?format=json&limit=60`),
    getJSON(`${OPENF1}/drivers?meeting_key=latest`),
  ])
  const constructorStandings = constructors.MRData.StandingsTable.StandingsLists[0]
  const driverStandings = drivers.MRData.StandingsTable.StandingsLists[0]
  return {
    races: races.MRData.RaceTable.Races,
    teams: buildTeams(
      constructorStandings?.ConstructorStandings ?? [],
      driverStandings?.DriverStandings ?? [],
      dedupeDrivers(openF1),
    ),
    round: driverStandings?.round ?? '',
  }
}

export async function loadSeason(render) {
  let live = null
  let shown = ''

  const show = (season) => {
    const content = JSON.stringify(season)
    if (content === shown) return
    shown = content
    render(season)
  }

  const backup = fetchBackup().then((season) => live ?? show(season))

  try {
    live = await fetchLive()
    show(live)
    backup.catch(() => {})
  } catch (error) {
    console.warn('Données en direct indisponibles, repli sur la sauvegarde.', error)
    const banner = document.getElementById('bandeau')
    try {
      await backup
      document.getElementById('note-sauvegarde').hidden = false
    } catch {
      banner.textContent = 'Données indisponibles pour le moment'
    }
    banner.hidden = false
  }
}

const results = new Map()

export async function fetchResults(round) {
  if (!results.has(round)) {
    const data = await getJSON(`${JOLPICA}/${encodeURIComponent(round)}/results/?format=json&limit=30`)
    results.set(round, data.MRData.RaceTable.Races[0]?.Results ?? [])
  }
  return results.get(round)
}

export function clone(templateId, fields = {}) {
  const node = document.getElementById(templateId).content.firstElementChild.cloneNode(true)
  fill(node, fields)
  return node
}

export function fill(node, fields) {
  for (const [name, value] of Object.entries(fields)) {
    node.querySelector(`[data-champ="${name}"]`).textContent = value
  }
}

export function replaceItems(list, items) {
  const key = list.contains(document.activeElement) ? document.activeElement.dataset.cle : null
  list.replaceChildren(...items)
  if (key) list.querySelector(`[data-cle="${CSS.escape(key)}"]`)?.focus({ preventScroll: true })
}

const inView = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue
      target.classList.add('vu')
      inView.unobserve(target)
    }
  },
  { threshold: 0.4 },
)

function svg(name, attributes, text = '') {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
  element.textContent = text
  return element
}

let circuits

export async function drawTrack(box, circuitId, showCorners = false) {
  circuits ??= getJSON(dataUrl('circuits.json')).catch(() => ({}))
  const trace = (await circuits)[circuitId]
  box.classList.toggle('sans-trace', !trace)

  if (!trace) {
    const message = document.createElement('p')
    message.className = 'tech'
    message.textContent = 'Tracé vectoriel non publié pour ce circuit'
    box.replaceChildren(message)
    return
  }

  const map = svg('svg', { viewBox: '0 0 1000 1000', role: 'img', 'aria-label': `Tracé, ${trace.name}` })
  map.append(
    svg('path', { d: trace.path, class: 'trace-fond' }),
    svg('path', { d: trace.path, class: 'trace', pathLength: 1 }),
  )
  if (showCorners) {
    for (const { n, x, y } of trace.corners) {
      map.append(
        svg('circle', { cx: x, cy: y, r: 8, class: 'virage' }),
        svg('text', { x, y: y - 26, class: 'virage-numero tabular' }, n),
      )
    }
  }
  box.replaceChildren(map)
  inView.observe(map)
}

const pad = (n) => String(n).padStart(2, '0')
let countdown

export function showNextRace(races, onStart) {
  const next = document.getElementById('prochain')
  const end = document.getElementById('fin-de-saison')
  const race = nextRace(races)

  clearInterval(countdown)
  next.hidden = !race
  end.hidden = Boolean(race) || races.length === 0

  if (!race) {
    const year = Number(races[0]?.season)
    if (year) fill(end, { annee: year, suivante: year + 1, manches: races.length })
    return null
  }

  const { name, locality, country } = localise(race)
  fill(next, {
    manche: race.round,
    nom: name,
    lieu: `${race.Circuit.circuitName}, ${locality}, ${country}`,
  })
  drawTrack(next.querySelector('.circuit'), race.Circuit.circuitId)

  const start = raceStart(race)
  const tick = () => {
    const { d, h, m, s } = splitDuration(start - Date.now())
    fill(next, { jours: pad(d), heures: pad(h), minutes: pad(m), secondes: pad(s) })
    if (start <= Date.now()) onStart()
  }
  countdown = setInterval(tick, 1000)
  tick()
  return race
}

export function followScroll(element, progress) {
  let value = progress()
  let last = 0
  let frame = 0

  const step = (time) => {
    const goal = progress()
    value += (goal - value) * (1 - Math.exp(-(last ? time - last : 16) / 220))
    if (Math.abs(goal - value) < 0.0001) value = goal
    element.style.setProperty('--avance', value)
    last = value === goal ? 0 : time
    frame = last && requestAnimationFrame(step)
  }
  const wake = () => {
    frame ||= requestAnimationFrame(step)
  }

  element.style.setProperty('--avance', value)
  addEventListener('scroll', wake, { passive: true })
  addEventListener('resize', wake)
}

for (const magnet of document.querySelectorAll('.aimant')) {
  const link = magnet.firstElementChild
  magnet.addEventListener('mousemove', (event) => {
    if (reducedMotion.matches) return
    const box = magnet.getBoundingClientRect()
    const x = (event.clientX - (box.left + box.width / 2)) * 0.25
    const y = (event.clientY - (box.top + box.height / 2)) * 0.25
    link.style.translate = `${x}px ${y}px`
  })
  magnet.addEventListener('mouseleave', () => {
    link.style.translate = ''
  })
}
