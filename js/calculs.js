export const TEAM_NAME_TO_ID = {
  Alpine: 'alpine',
  'Aston Martin': 'aston_martin',
  Audi: 'audi',
  'Cadillac F1 Team': 'cadillac',
  Cadillac: 'cadillac',
  Ferrari: 'ferrari',
  'Haas F1 Team': 'haas',
  McLaren: 'mclaren',
  Mercedes: 'mercedes',
  'Racing Bulls': 'rb',
  'RB F1 Team': 'rb',
  'Red Bull Racing': 'red_bull',
  'Red Bull': 'red_bull',
  Williams: 'williams',
}

export const FALLBACK_COLOURS = {
  alpine: '#0093CC',
  aston_martin: '#229971',
  audi: '#00505C',
  cadillac: '#B3A369',
  ferrari: '#E8002D',
  haas: '#B6BABD',
  mclaren: '#F47600',
  mercedes: '#27F4D2',
  rb: '#6692FF',
  red_bull: '#3671C6',
  williams: '#64C4FF',
}

export const UNKNOWN_COLOUR = '#8A8F98'

export const TEAM_SHORT = {
  alpine: 'Alpine',
  aston_martin: 'Aston Martin',
  audi: 'Audi',
  cadillac: 'Cadillac',
  ferrari: 'Ferrari',
  haas: 'Haas',
  mclaren: 'McLaren',
  mercedes: 'Mercedes',
  rb: 'Racing Bulls',
  red_bull: 'Red Bull',
  williams: 'Williams',
}

const SESSION_FIELDS = [
  ['FirstPractice', 'Essais libres 1', 'practice'],
  ['SecondPractice', 'Essais libres 2', 'practice'],
  ['ThirdPractice', 'Essais libres 3', 'practice'],
  ['SprintQualifying', 'Qualifications sprint', 'qualifying'],
  ['Sprint', 'Sprint', 'sprint'],
  ['Qualifying', 'Qualifications', 'qualifying'],
]

function parseSession(date, time) {
  if (!date) return null
  const iso = time ? `${date}T${time.endsWith('Z') ? time : `${time}Z`}` : `${date}T00:00:00Z`
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export const raceStart = (race) => parseSession(race.date, race.time)

export const isSprintWeekend = (race) => Boolean(race.Sprint)

export function buildWeekend(race) {
  const sessions = SESSION_FIELDS.filter(([field]) => race[field]).map(([field, label, kind]) => ({
    label,
    kind,
    start: parseSession(race[field].date, race[field].time),
  }))
  sessions.push({ label: 'Course', kind: 'race', start: raceStart(race) })
  return sessions.sort((a, b) => a.start - b.start)
}

export function nextSession(races, now = new Date()) {
  return (
    races
      .flatMap((race) => buildWeekend(race).map((session) => ({ race, session })))
      .filter(({ session }) => session.start > now)
      .sort((a, b) => a.session.start - b.session.start)[0] ?? null
  )
}

export function nextRace(races, now = new Date()) {
  return races.filter((race) => raceStart(race) > now).sort((a, b) => raceStart(a) - raceStart(b))[0] ?? null
}

export const dedupeDrivers = (drivers) => [
  ...new Map(drivers.map((driver) => [driver.driver_number, driver])).values(),
]

export function teamColours(drivers) {
  const colours = { ...FALLBACK_COLOURS }
  for (const driver of drivers) {
    const id = TEAM_NAME_TO_ID[driver.team_name]
    if (id && driver.team_colour) colours[id] = `#${driver.team_colour.replace(/^#/, '')}`
  }
  return colours
}

const teamName = (constructor) => TEAM_SHORT[constructor.constructorId] ?? constructor.name

export function buildTeams(constructorStandings, driverStandings, openF1Drivers) {
  const colours = teamColours(dedupeDrivers(openF1Drivers))
  const byTeam = new Map()

  for (const { Driver, Constructors, position, points, wins } of driverStandings) {
    const constructorId = Constructors.at(-1)?.constructorId
    if (!constructorId) continue

    if (!byTeam.has(constructorId)) byTeam.set(constructorId, [])
    byTeam.get(constructorId).push({
      driverId: Driver.driverId,
      firstName: Driver.givenName,
      lastName: Driver.familyName,
      code: Driver.code ?? Driver.familyName.slice(0, 3).toUpperCase(),
      number: Driver.permanentNumber ? Number(Driver.permanentNumber) : null,
      nationality: Driver.nationality,
      position: Number(position),
      points: Number(points),
      wins: Number(wins),
      otherTeams: Constructors.slice(0, -1).map(teamName),
    })
  }

  return constructorStandings.map(({ Constructor, position, points, wins }) => ({
    constructorId: Constructor.constructorId,
    name: teamName(Constructor),
    nationality: Constructor.nationality,
    colour: colours[Constructor.constructorId] ?? UNKNOWN_COLOUR,
    position: Number(position),
    points: Number(points),
    wins: Number(wins),
    drivers: (byTeam.get(Constructor.constructorId) ?? []).sort((a, b) => a.position - b.position),
  }))
}

export function splitDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  }
}

export const isClassified = (result) => /^\d+$/.test(result.positionText)

export function resultGap(result, winnerLaps) {
  if (result.positionText === 'W') return 'Non partant'
  if (result.positionText === 'D') return 'Disqualifié'
  if (!isClassified(result)) return result.status === 'Lapped' ? 'Non classé' : 'Abandon'

  const behind = winnerLaps - Number(result.laps)
  if (behind > 0) return `+${behind} tour${behind > 1 ? 's' : ''}`
  return result.Time?.time ?? '—'
}
