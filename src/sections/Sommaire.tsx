import { useMemo } from 'react'
import { Reveal } from '../components/ui.tsx'
import { ERAS } from '../data/eras.ts'
import { localise } from '../data/labels.ts'
import { ROUTES, href } from '../lib/routes.ts'
import { nextRace } from '../lib/season.ts'
import type { Race, Team } from '../lib/types.ts'

export function Sommaire({ races, teams }: { races: Race[]; teams: Team[] }) {
  const teasers = useMemo(() => {
    const upcoming = nextRace(races)
    const drivers = teams.reduce((n, t) => n + t.drivers.length, 0)

    return {
      'ecuries/': teams.length
        ? `${teams.length} écuries, ${drivers} pilotes classés`
        : 'La grille',
      'calendrier/': upcoming
        ? `Prochain : ${localise(upcoming).name}`
        : `${races.length} Grands Prix`,
      'histoire/': `${ERAS.length} époques, de 1950 à aujourd’hui`,
    } as Record<string, string>
  }, [races, teams])

  return (
    <section className="px-[var(--gutter)] py-[12vh]">
      <ul className="border-t border-[var(--grid-line)]">
        {ROUTES.map((route, i) => (
          <Reveal as="li" key={route.path} delay={i * 70}>
            <a
              href={href(route.path)}
              className="pressable group flex items-center gap-6 border-b border-[var(--grid-line)] py-8 hover:bg-void"
            >
              <span aria-hidden className={`zone zone-${Number(route.index)}`}>{Number(route.index)}</span>

              <span className="min-w-0 flex-1">
                <span className="display block text-[clamp(1.2rem,4.2vw,2.7rem)]">{route.label}</span>
                <span className="mt-1 block text-sm text-carbon-300">{teasers[route.path]}</span>
              </span>

            </a>
          </Reveal>
        ))}
      </ul>
    </section>
  )
}
