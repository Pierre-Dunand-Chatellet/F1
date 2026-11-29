import { Page } from '../components/Page.tsx'
import { mount } from '../mount.tsx'
import { History } from '../sections/History.tsx'

function Histoire() {
  return (
    <Page>
      <History />
    </Page>
  )
}

mount(<Histoire />)
