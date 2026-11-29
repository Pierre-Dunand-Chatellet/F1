export interface CircuitTrace {
  name: string
  path: string
  corners: { n: number; x: number; y: number }[]
}

export interface Session {
  date: string
  time?: string
}

export interface Circuit {
  circuitId: string
  circuitName: string
  url: string
  Location: { lat: string; long: string; locality: string; country: string }
}

export interface Race {
  season: string
  round: string
  raceName: string
  url: string
  Circuit: Circuit
  date: string
  time?: string
  FirstPractice?: Session
  SecondPractice?: Session
  ThirdPractice?: Session
  Qualifying?: Session
  Sprint?: Session
  SprintQualifying?: Session
}

export interface Constructor {
  constructorId: string
  name: string
  nationality: string
  url: string
}

export interface Driver {
  driverId: string
  permanentNumber?: string
  code?: string
  givenName: string
  familyName: string
  nationality: string
  url: string
}

export interface DriverStanding {
  position: string
  points: string
  wins: string
  Driver: Driver
  Constructors: Constructor[]
}

export interface ConstructorStanding {
  position: string
  points: string
  wins: string
  Constructor: Constructor
}

export interface StandingsList<T> {
  season: string
  round: string
  DriverStandings?: T extends DriverStanding ? DriverStanding[] : never
  ConstructorStandings?: T extends ConstructorStanding ? ConstructorStanding[] : never
}

export interface OpenF1Driver {
  driver_number: number
  full_name: string
  first_name: string | null
  last_name: string | null
  name_acronym: string
  team_name: string
  team_colour: string | null
}

export interface SeasonSnapshot {
  generatedAt: string
  season: string
  races: Race[]
  driverStandings: { season: string; round: string; DriverStandings: DriverStanding[] } | null
  constructorStandings:
    | { season: string; round: string; ConstructorStandings: ConstructorStanding[] }
    | null
  drivers: OpenF1Driver[]
}

export interface Team {
  constructorId: string
  name: string
  nationality: string
  colour: string
  position: number
  points: number
  wins: number
  drivers: TeamDriver[]
}

export interface TeamDriver {
  driverId: string
  firstName: string
  lastName: string
  code: string
  number: number | null
  nationality: string
  position: number
  points: number
  wins: number
  otherTeams: string[]
}

export interface WeekendSession {
  label: string
  start: Date | null
  kind: 'practice' | 'qualifying' | 'sprint' | 'race'
}

export interface RaceResult {
  position: string
  positionText: string
  points: string
  laps: string
  status: string
  Driver: Driver
  Constructor: Constructor
  Time?: { time: string }
  FastestLap?: { rank: string }
}
