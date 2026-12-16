import { localise } from './libelles.js?v=20261216-1'
import { clone, loadSeason, showNextRace } from './commun.js?v=20261216-1'

const VISIBLE = 10
const byId = (id) => document.getElementById(id)

function driverRow(driver) {
  const row = clone('gabarit-pilote', {
    position: driver.position,
    prenom: `${driver.firstName} `,
    nom: driver.lastName,
    ecurie: driver.team,
    victoires: driver.wins > 0 ? `${driver.wins} victoire${driver.wins > 1 ? 's' : ''}` : '',
    points: driver.points,
  })
  row.classList.toggle('premier', driver.position === 1)
  row.querySelector('.couleur').style.background = driver.colour
  return row
}

function showStandings(teams, round) {
  const drivers = teams
    .flatMap((team) => team.drivers.map((driver) => ({ ...driver, team: team.name, colour: team.colour })))
    .sort((a, b) => a.position - b.position)
  const others = drivers.length - VISIBLE

  byId('classement').hidden = drivers.length === 0
  byId('classement-manche').textContent = round ? `Pilotes, après la manche ${round}.` : 'Pilotes.'
  byId('classement-tete').replaceChildren(...drivers.slice(0, VISIBLE).map(driverRow))
  byId('classement-suite').replaceChildren(...drivers.slice(VISIBLE).map(driverRow))
  byId('classement-autres').hidden = others <= 0
  byId('classement-nombre').textContent = others
  return drivers.length
}

loadSeason(function render({ races, teams, round }) {
  const upcoming = showNextRace(races, () => render({ races, teams, round }))
  const drivers = showStandings(teams, round)

  if (races[0]) {
    for (const year of document.querySelectorAll('[data-annee]')) year.textContent = races[0].season
  }
  byId('etat-saison').textContent = upcoming
    ? 'La saison en cours, mise à jour à chaque course.'
    : 'La saison est terminée, les résultats restent en ligne.'
  byId('sommaire-ecuries').textContent = teams.length
    ? `${teams.length} écuries, ${drivers} pilotes classés`
    : 'La grille'
  byId('sommaire-calendrier').textContent = upcoming
    ? `Prochain : ${localise(upcoming).name}`
    : `${races.length} Grands Prix`
})
