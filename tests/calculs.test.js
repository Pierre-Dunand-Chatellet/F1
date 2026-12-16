import assert from 'node:assert/strict'
import {
  buildTeams,
  buildWeekend,
  dedupeDrivers,
  nextRace,
  nextSession,
  resultGap,
  splitDuration,
  teamColours,
} from '../js/calculs.js'

const constructor_ = (constructorId, name) => ({
  constructorId,
  name,
  nationality: 'X',
  url: '',
})

const standing = (position, driverId, ...constructorIds) => ({
  position,
  points: '10',
  wins: '0',
  Driver: { driverId, givenName: 'A', familyName: 'B', nationality: 'X', url: '' },
  Constructors: constructorIds.map((id) => constructor_(id, id)),
})

const race = (over) => ({
  season: '2026',
  raceName: `GP ${over.round}`,
  url: '',
  Circuit: {
    circuitId: 'x',
    circuitName: 'X',
    url: '',
    Location: { lat: '0', long: '0', locality: 'X', country: 'X' },
  },
  ...over,
})

{
  const sprint = race({
    round: '2',
    date: '2026-03-15',
    time: '07:00:00Z',
    FirstPractice: { date: '2026-03-13', time: '03:30:00Z' },
    SprintQualifying: { date: '2026-03-13', time: '07:30:00Z' },
    Sprint: { date: '2026-03-14', time: '03:00:00Z' },
    Qualifying: { date: '2026-03-14', time: '07:00:00Z' },
  })

  assert.deepEqual(
    buildWeekend(sprint).map((s) => s.label),
    ['Essais libres 1', 'Qualifications sprint', 'Sprint', 'Qualifications', 'Course'],
    'un week-end sprint doit etre trie chronologiquement, pas selon un ordre fige',
  )

  assert.equal(buildWeekend(sprint).at(-1)?.start?.toISOString(), '2026-03-15T07:00:00.000Z')
}

{
  const sansHeure = buildWeekend(race({ round: '1', date: '2026-03-08' }))
  assert.equal(sansHeure.length, 1)
  assert.equal(sansHeure[0]?.start?.toISOString(), '2026-03-08T00:00:00.000Z')
}

{
  const saison = [
    race({ round: '1', date: '2026-03-08', time: '04:00:00Z' }),
    race({
      round: '2',
      date: '2026-03-15',
      time: '07:00:00Z',
      FirstPractice: { date: '2026-03-13', time: '03:30:00Z' },
    }),
  ]

  const entre = nextSession(saison, new Date('2026-03-10T00:00:00Z'))
  assert.equal(entre?.session.label, 'Essais libres 1')
  assert.equal(entre?.race.round, '2')
  assert.equal(nextRace(saison, new Date('2026-03-10T00:00:00Z'))?.round, '2')

  assert.equal(
    nextSession(saison, new Date('2026-03-08T04:30:00Z'))?.race.round,
    '2',
    'une seance commencee ne doit plus etre proposee',
  )

  assert.equal(nextSession(saison, new Date('2026-12-31T00:00:00Z')), null)
  assert.equal(nextRace(saison, new Date('2026-12-31T00:00:00Z')), null)
}

{
  const brut = [
    { driver_number: 1, team_name: 'McLaren', team_colour: 'F47600' },
    { driver_number: 1, team_name: 'McLaren', team_colour: 'F47600' },
    { driver_number: 44, team_name: 'Ferrari', team_colour: null },
  ]

  assert.equal(dedupeDrivers(brut).length, 2, 'OpenF1 renvoie une ligne par session')

  const couleurs = teamColours(brut)
  assert.equal(couleurs.mclaren, '#F47600', "le '#' manquant doit etre ajoute")
  assert.equal(couleurs.ferrari, '#E8002D', 'team_colour null doit retomber sur la teinte figee')
  assert.equal(couleurs.red_bull, '#3671C6', 'une ecurie absente garde sa teinte de secours')
}

{
  const constructors = [
    { position: '1', points: '500', wins: '8', Constructor: constructor_('mercedes', 'Mercedes') },
    { position: '2', points: '400', wins: '2', Constructor: constructor_('red_bull', 'Red Bull') },
  ]

  const equipes = buildTeams(
    constructors,
    [
      standing('2', 'russell', 'mercedes'),
      standing('1', 'antonelli', 'mercedes'),
      standing('9', 'someone', 'unknown_team'),
    ],
    [],
  )

  assert.equal(equipes.length, 2)
  assert.deepEqual(
    equipes[0]?.drivers.map((x) => x.driverId),
    ['antonelli', 'russell'],
    'les pilotes doivent etre ordonnes par position au championnat',
  )
  assert.equal(equipes[1]?.drivers.length, 0, 'une ecurie sans pilote connu ne doit pas planter')
  assert.equal(equipes[0]?.name, 'Mercedes')
}

{
  const equipes = buildTeams(
    [
      { position: '1', points: '1', wins: '0', Constructor: constructor_('red_bull', 'Red Bull') },
      { position: '2', points: '1', wins: '0', Constructor: constructor_('rb', 'RB') },
    ],
    [standing('9', 'lawson', 'rb', 'red_bull')],
    [],
  )

  assert.equal(equipes[0]?.drivers.length, 1, 'rattache a la derniere ecurie listee')
  assert.equal(equipes[1]?.drivers.length, 0, 'et pas a la precedente')
  assert.deepEqual(equipes[0]?.drivers[0]?.otherTeams, ['Racing Bulls'])
  assert.deepEqual(
    buildTeams(
      [{ position: '1', points: '1', wins: '0', Constructor: constructor_('rb', 'RB') }],
      [standing('11', 'lindblad', 'rb')],
      [],
    )[0]?.drivers[0]?.otherTeams,
    [],
    'un pilote fidele n a pas d ecurie precedente',
  )
}

assert.deepEqual(splitDuration(0), { d: 0, h: 0, m: 0, s: 0 })
assert.deepEqual(
  splitDuration(-5000),
  { d: 0, h: 0, m: 0, s: 0 },
  'un delai passe ne part pas en negatif',
)
assert.deepEqual(splitDuration(90_061_000), { d: 1, h: 1, m: 1, s: 1 })

const result = (positionText, laps, status, time) => ({
  positionText,
  laps,
  status,
  Time: time ? { time } : undefined,
})

assert.equal(resultGap(result('2', '58', 'Finished', '+2.974'), 58), '+2.974')
assert.equal(resultGap(result('7', '57', 'Lapped', '+4.593'), 58), '+1 tour')
assert.equal(resultGap(result('16', '55', 'Lapped', '+7.850'), 58), '+3 tours')
assert.equal(resultGap(result('R', '43', 'Lapped'), 58), 'Non classé')
assert.equal(resultGap(result('R', '21', 'Retired'), 58), 'Abandon')
assert.equal(resultGap(result('W', '0', 'Did not start'), 58), 'Non partant')
assert.equal(resultGap(result('D', '58', 'Disqualified', '+9.000'), 58), 'Disqualifié')

console.log('calculs : tout passe')
