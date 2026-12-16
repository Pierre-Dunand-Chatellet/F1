import {
  FALLBACK_COLOURS,
  TEAM_SHORT,
  UNKNOWN_COLOUR,
  buildWeekend,
  isClassified,
  isSprintWeekend,
  raceStart,
  resultGap,
} from './calculs.js?v=20261216-1'
import { localise } from './libelles.js?v=20261216-1'
import { clone, drawTrack, fetchResults, followScroll, loadSeason, replaceItems, showNextRace } from './commun.js?v=20261216-1'

const list = document.getElementById('manches')
const phone = matchMedia('(max-width: 767px)')
const dateFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

function message(text) {
  const p = document.createElement('p')
  p.className = 'tech discret'
  p.textContent = text
  return p
}

function weekend(race) {
  const block = clone('gabarit-programme')
  block.querySelector('ul').append(
    ...buildWeekend(race).map(({ label, kind, start }) => {
      const row = clone('gabarit-seance', {
        nom: label,
        horaire: start ? `${dateFormat.format(start)}, ${timeFormat.format(start)}` : 'horaire à venir',
      })
      row.classList.toggle('course', kind === 'race')
      return row
    }),
  )
  return block
}

function resultRow(result, winnerLaps) {
  const { Driver, Constructor } = result
  const row = clone('gabarit-resultat', {
    position: isClassified(result) ? result.positionText : '—',
    prenom: `${Driver.givenName} `,
    nom: Driver.familyName,
    ecurie: TEAM_SHORT[Constructor.constructorId] ?? Constructor.name,
    ecart: resultGap(result, winnerLaps),
    points: Number(result.points) > 0 ? `+${result.points}` : '',
  })
  row.classList.toggle('premier', result.position === '1')
  row.querySelector('.couleur').style.background = FALLBACK_COLOURS[Constructor.constructorId] ?? UNKNOWN_COLOUR
  if (result.FastestLap?.rank !== '1') row.querySelector('.meilleur-tour').remove()
  return row
}

async function results(round) {
  try {
    const rows = await fetchResults(round)
    if (rows.length === 0) return message('Classement pas encore publié.')
    const block = clone('gabarit-classement')
    block.querySelector('ol').append(...rows.map((row) => resultRow(row, Number(rows[0].laps))))
    return block
  } catch {
    return message('Classement indisponible pour le moment.')
  }
}

function open(row, race, past) {
  const details = clone('gabarit-details')
  drawTrack(details.querySelector('.circuit'), race.Circuit.circuitId, true)
  if (past) {
    const waiting = message('Chargement du classement…')
    details.append(waiting)
    results(race.round).then((block) => waiting.replaceWith(block))
  } else {
    details.append(weekend(race))
  }
  row.querySelector('.volet > div').replaceChildren(details)
  row.querySelector('button').setAttribute('aria-expanded', 'true')
}

const close = (row) => row.querySelector('button').setAttribute('aria-expanded', 'false')
const isOpen = (row) => row.querySelector('button').getAttribute('aria-expanded') === 'true'

function raceRow(race, upcoming, wasOpen) {
  const start = raceStart(race)
  const past = start < Date.now()
  const { name, locality, country } = localise(race)
  const row = clone('gabarit-manche', {
    manche: race.round,
    nom: name,
    lieu: `${locality}, ${country}`,
    date: start ? dateFormat.format(start) : '—',
  })
  const button = row.querySelector('button')
  button.dataset.cle = race.round
  row.classList.toggle('passee', past && race.round !== upcoming?.round)
  if (!isSprintWeekend(race)) row.querySelector('.sprint').remove()
  if (wasOpen) open(row, race, past)

  button.addEventListener('click', () => {
    if (isOpen(row)) return close(row)
    if (phone.matches) [...list.children].filter(isOpen).forEach(close)
    open(row, race, past)
    setTimeout(() => {
      if (row.getBoundingClientRect().top < 0) row.scrollIntoView({ block: 'start' })
    }, 320)
  })
  return row
}

loadSeason(function render({ races }) {
  const upcoming = showNextRace(races, () => render({ races }))
  const opened = [...list.children].filter(isOpen).map((row) => row.querySelector('button').dataset.cle)
  replaceItems(list, races.map((race) => raceRow(race, upcoming, opened.includes(race.round))))
})

followScroll(list, () => {
  const { top, height } = list.getBoundingClientRect()
  return Math.min(1, Math.max(0, (innerHeight * 0.8 - top) / (height + innerHeight * 0.2)))
})
