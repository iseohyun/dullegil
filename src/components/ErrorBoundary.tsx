import { Component, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode; scope?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[dullegil:${this.props.scope || 'app'}]`, error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: '24px 16px', maxWidth: 560, margin: '24px auto' }} role="alert">
        <h2 style={{ margin: '0 0 8px' }}>문제가 생겼습니다</h2>
        <p style={{ color: 'var(--muted)', margin: '0 0 16px', fontSize: '0.9rem' }}>
          {this.state.error.message || '화면을 그리는 중 알 수 없는 오류가 발생했습니다.'}
        </p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            style={{ padding: '8px 14px', borderRadius: 'var(--r-md)', border: '1px solid var(--line)', background: 'var(--surface)' }}
          >
            다시 시도
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ padding: '8px 14px', borderRadius: 'var(--r-md)', border: 'none', background: 'var(--fg)', color: 'var(--bg)' }}
          >
            새로 고침
          </button>
        </div>
      </div>
    );
  }
}
