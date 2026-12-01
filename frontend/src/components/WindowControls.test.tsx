// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PageHeader } from './PageHeader'
import { DesktopTitleBar, WindowControls } from './WindowControls'

describe('window controls in a browser', () => {
  afterEach(cleanup)

  it('render nothing outside the desktop shell', () => {
    const { container } = render(
      <>
        <WindowControls />
        <DesktopTitleBar />
      </>,
    )
    expect(container.innerHTML).toBe('')
  })

  it('leave a header without right-hand content with only the search button', () => {
    const { container } = render(<PageHeader left={<span>Title</span>} />)
    const buttons = container.querySelectorAll('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0].getAttribute('aria-label')).toBe('Search')
  })
})
