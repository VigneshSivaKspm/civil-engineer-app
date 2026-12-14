import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Last line of defence; keeps the data and offers a reload instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('BuildOne crashed', error, info.componentStack)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ padding: 32, textAlign: 'center', fontFamily: 'system-ui' }}>
        <h1>BuildOne could not start</h1>
        <p>Your saved data is still in this browser. Reload to try again.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 44, padding: '0 20px' }}>Reload</button>
      </div>
    )
  }
}
