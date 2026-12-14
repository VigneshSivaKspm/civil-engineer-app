import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from '@/app/App'
import { router } from '@/app/router'
import { useSession } from '@/store/session'

const go = async (path: string) => {
  await act(async () => { await router.navigate(path) })
}

describe('sign in and route protection', () => {
  beforeEach(async () => {
    useSession.getState().logout()
    await router.navigate('/login')
  })

  it('shows validation and signs in with the form', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email')
    fireEvent.change(screen.getByLabelText('Email or mobile number'), { target: { value: 'customer@demo.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'demo123' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sign in' })) })
    await waitFor(() => expect(router.state.location.pathname).toBe('/customer'), { timeout: 20000 })
    // The first visit compiles the lazily loaded screen, which can be slow on a busy machine.
  }, 30000)

  it('redirects signed-out and wrong-role visitors', async () => {
    render(<App />)
    await go('/engineer')
    expect(router.state.location.pathname).toBe('/login')
    act(() => useSession.getState().loginAs('user-cus'))
    await go('/engineer/payroll')
    expect(router.state.location.pathname).toBe('/unauthorized')
  })
})
