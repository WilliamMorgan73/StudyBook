import type { ReactElement } from 'react'

import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'

import { queryClient } from '@/lib/queries'

/** Renders inside the app's query cache, emptied first so no test sees another's data. */
export function renderWithQuery(ui: ReactElement) {
  queryClient.clear()
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}
