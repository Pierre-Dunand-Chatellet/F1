import { nationality } from './libelles.js?v=20261216-1'
import { clone, fill, loadSeason, reducedMotion, replaceItems } from './commun.js?v=20261216-1'

const grid = document.getElementById('grille')
const dialog = document.getElementById('fiche')
let openId = null

function teamCard(team) {
  const item = clone('gabarit-ecurie', {
    position: `P${team.position}`,
    points: `${team.points} pts`,
    nom: team.name,
  })
  const card = item.querySelector('button')
  card.dataset.cle = team.constructorId
  card.setAttribute('aria-label', `Fiche de l'écurie ${team.name}`)
  card.querySelector('.livree').style.background = team.colour
  card.querySelector('.carte-pilotes').append(
    ...team.drivers.map((driver) =>
      clone('gabarit-carte-pilote', {
        prenom: `${driver.firstName} `,
        nom: driver.lastName,
        numero: driver.number ?? '—',
      }),
    ),
  )
  card.addEventListener('click', () => {
    openId = team.constructorId
    transition(card, dialog, () => {
      fillDialog(team)
      dialog.showModal()
    })
  })
  return item
}

function fillDialog(team) {
  fill(dialog, {
    nationalite: nationality(team.nationality),
    nom: team.name,
    position: `P${team.position}`,
    points: team.points,
    victoires: team.wins,
  })
  dialog.setAttribute('aria-label', team.name)
  dialog.querySelector('.livree').style.background = team.colour
  dialog.querySelector('ul').replaceChildren(
    ...team.drivers.map((driver) => {
      const former = driver.otherTeams.length > 0 ? `, aussi ${driver.otherTeams.join(', ')}` : ''
      const row = clone('gabarit-fiche-pilote', {
        numero: driver.number ?? '--',
        prenom: `${driver.firstName} `,
        nom: driver.lastName,
        detail: `${driver.code}, ${nationality(driver.nationality)}${former}`,
        position: `P${driver.position}`,
        points: `${driver.points} pts`,
      })
      row.firstElementChild.style.color = team.colour
      return row
    }),
  )
}

function nameParts(element, named) {
  const parts = [element, element.querySelector('.livree'), element.querySelector('[data-champ="nom"]')]
  parts.forEach((part, i) => {
    part.style.viewTransitionName = named ? `fiche-${i}` : ''
  })
}

let running = null

function transition(from, to, change) {
  if (!document.startViewTransition || reducedMotion.matches) return change()

  nameParts(from, true)
  const current = document.startViewTransition(() => {
    nameParts(from, false)
    change()
    nameParts(to, true)
  })
  running = current
  current.ready.catch(() => {})
  current.finished.finally(() => {
    if (running === current) nameParts(to, false)
  })
}

function close() {
  const card = grid.querySelector(`[data-cle="${CSS.escape(openId)}"]`)
  openId = null
  if (card) transition(dialog, card, () => dialog.close())
  else dialog.close()
}

dialog.addEventListener('cancel', (event) => {
  event.preventDefault()
  close()
})
dialog.addEventListener('click', (event) => {
  if (event.target === dialog || event.target.closest('.fermer')) close()
})

loadSeason(({ teams }) => {
  replaceItems(grid, teams.map(teamCard))
  const team = teams.find(({ constructorId }) => constructorId === openId)
  if (team) fillDialog(team)
})
