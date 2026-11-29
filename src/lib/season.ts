import type {
  ConstructorStanding,
  DriverStanding,
  OpenF1Driver,
  Race,
  RaceResult,
  Team,
  TeamDriver,
  WeekendSession,
} from './types.ts'
import { FALLBACK_COLOURS, TEAM_NAME_TO_ID, TEAM_SHORT } from '../data/teams.ts'

function parseSession(date: string | undefined, time: string | undefined): Date | null {
  if (!date) return null
  const iso = time ? `${date}T${time.endsWith('Z') ? time : `${time}Z`}` : `${date}T00:00:00Z`
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

const SESSION_FIELDS = [
  ['FirstPractice', 'Essais libres 1', 'practice'],
  ['SecondPractice', 'Essais libres 2', 'practice'],
  ['ThirdPractice', 'Essais libres 3', 'practice'],
  ['SprintQualifying', 'Qualifications sprint', 'qualifying'],
  ['Sprint', 'Sprint', 'sprint'],
  ['Qualifying', 'Qualifications', 'qualifying'],
] as const

export function buildWeekend(race: Race): WeekendSession[] {
  const sessions: WeekendSession[] = []

  for (const [field, label, kind] of SESSION_FIELDS) {
    const s = race[field]
    if (s) sessions.push({ label, kind, start: parseSession(s.date, s.time) })
  }
  sessions.push({ label: 'Course', kind: 'race', start: parseSession(race.date, race.time) })

  return sessions.sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0))
}

export const isSprintWeekend = (race: Race): boolean => Boolean(race.Sprint)

export const raceStart = (race: Race): Date | null => parseSession(race.date, race.time)

export function nextSession(
  races: Race[],
  now: Date = new Date(),
): { race: Race; session: WeekendSession } | null {
  return upcomingIn(sessionTimeline(races), now.getTime())
}

export interface TimelineEntry {
  race: Race
  session: WeekendSession
  t: number
}

export function sessionTimeline(races: Race[]): TimelineEntry[] {
  const entries: TimelineEntry[] = []

  for (const race of races) {
    for (const session of buildWeekend(race)) {
      if (session.start) entries.push({ race, session, t: session.start.getTime() })
    }
  }

  return entries.sort((a, b) => a.t - b.t)
}

export function upcomingIn(timeline: TimelineEntry[], now: number): TimelineEntry | null {
  return timeline.find((e) => e.t > now) ?? null
}

export function nextRace(races: Race[], now: Date = new Date()): Race | null {
  const upcoming = races
    .filter((r) => {
      const start = raceStart(r)
      return start !== null && start.getTime() > now.getTime()
    })
    .sort((a, b) => raceStart(a)!.getTime() - raceStart(b)!.getTime())

  return upcoming[0] ?? null
}

export function dedupeDrivers(drivers: OpenF1Driver[]): OpenF1Driver[] {
  return [...new Map(drivers.map((d) => [d.driver_number, d])).values()]
}

export function teamColours(drivers: OpenF1Driver[]): Record<string, string> {
  const colours = { ...FALLBACK_COLOURS }

  for (const d of drivers) {
    const id = TEAM_NAME_TO_ID[d.team_name]
    if (id && d.team_colour) colours[id] = `#${d.team_colour.replace(/^#/, '')}`
  }

  return colours
}

export function buildTeams(
  constructorStandings: ConstructorStanding[],
  driverStandings: DriverStanding[],
  openF1Drivers: OpenF1Driver[],
): Team[] {
  const colours = teamColours(dedupeDrivers(openF1Drivers))
  const byTeam = new Map<string, TeamDriver[]>()

  for (const s of driverStandings) {
    const constructorId = s.Constructors.at(-1)?.constructorId
    if (!constructorId) continue

    const entry: TeamDriver = {
      driverId: s.Driver.driverId,
      firstName: s.Driver.givenName,
      lastName: s.Driver.familyName,
      code: s.Driver.code ?? s.Driver.familyName.slice(0, 3).toUpperCase(),
      number: s.Driver.permanentNumber ? Number(s.Driver.permanentNumber) : null,
      nationality: s.Driver.nationality,
      position: Number(s.position),
      points: Number(s.points),
      wins: Number(s.wins),
      otherTeams: s.Constructors.slice(0, -1).map((c) => TEAM_SHORT[c.constructorId] ?? c.name),
    }

    byTeam.set(constructorId, [...(byTeam.get(constructorId) ?? []), entry])
  }

  return constructorStandings.map((s) => ({
    constructorId: s.Constructor.constructorId,
    name: TEAM_SHORT[s.Constructor.constructorId] ?? s.Constructor.name,
    nationality: s.Constructor.nationality,
    colour: colours[s.Constructor.constructorId] ?? '#8A8F98',
    position: Number(s.position),
    points: Number(s.points),
    wins: Number(s.wins),
    drivers: (byTeam.get(s.Constructor.constructorId) ?? []).sort((a, b) => a.position - b.position),
  }))
}

export function splitDuration(ms: number): { d: number; h: number; m: number; s: number } {
  const total = Math.max(0, Math.floor(ms / 1000))
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  }
}

export function resultGap(r: RaceResult, winnerLaps: number): string {
  if (r.positionText === 'W') return 'Non partant'
  if (r.positionText === 'D') return 'Disqualifié'
  if (!/^\d+$/.test(r.positionText)) return r.status === 'Lapped' ? 'Non classé' : 'Abandon'

  const behind = winnerLaps - Number(r.laps)
  if (behind > 0) return `+${behind} tour${behind > 1 ? 's' : ''}`
  return r.Time?.time ?? '—'
}
