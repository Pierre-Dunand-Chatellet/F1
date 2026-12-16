import { followScroll } from './commun.js?v=20261216-1'

const section = document.getElementById('histoire')
const track = document.getElementById('piste')

let measured = ''

function fit() {
  const size = `${innerWidth} ${getComputedStyle(section).minHeight}`
  if (size === measured) return
  measured = size
  section.classList.remove('verticale')
  const cut = [...track.children].some((era) => era.scrollHeight > era.clientHeight)
  section.classList.toggle('verticale', cut)
}

section.getBoundingClientRect()
document.fonts.ready.then(() => {
  fit()
  addEventListener('resize', fit)
})

new ResizeObserver(() => {
  section.style.setProperty('--trajet', `${Math.max(0, track.scrollWidth - innerWidth)}px`)
}).observe(track)

followScroll(section, () =>
  Math.min(1, Math.max(0, scrollY / (section.offsetTop + section.offsetHeight - innerHeight))),
)
