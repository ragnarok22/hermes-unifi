import { FieldGrid } from '../components/field-grid'
import { Section } from '../components/primitives'
import type { ViewData } from '../types'
import { date, display, human } from '../utils/formatters'

export function ClientDetail({ data }: { data: ViewData }) {
  return (
    <Section title="Client information">
      <FieldGrid
        items={[
          ['Name', data.name],
          ['Connection', human(data.type)],
          ['Connected since', date(data.connectedAt)],
          ['Access type', human(data.access?.type)],
          ['Authorized', display(data.access?.authorized)],
          ['IP address', data.ipAddress],
          ['MAC address', data.macAddress],
          ['Uplink device ID', data.uplink?.deviceId],
        ]}
      />
    </Section>
  )
}
