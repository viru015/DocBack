import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface ErrorBoundaryProps {
  children: ReactNode
  fallbackTitle?: string
  fallbackDescription?: string
  onReset?: () => void
  homeHref?: string
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Log concise error name only; avoid rendering internal stack traces in UI
    if (typeof console !== 'undefined' && console.error) {
      console.error('[DocBack UI ErrorBoundary]', error.name, info.componentStack ? 'caught render error' : '')
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false })
    this.props.onReset?.()
  }

  private handleGoHome = () => {
    this.setState({ hasError: false })
    const target = this.props.homeHref ?? '/dashboard'
    if (typeof window !== 'undefined' && window.location) {
      window.location.assign(target)
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const title = this.props.fallbackTitle ?? 'Something went wrong loading this view'
    const description =
      this.props.fallbackDescription ??
      'An unexpected display error occurred. Your saved documents and session remain safe. Try again or return to your workspace.'

    return (
      <div className="flex min-h-[280px] items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-md border-destructive/35">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              {title}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            <Button type="button" size="sm" onClick={this.handleReset}>
              <RefreshCw className="h-4 w-4" />
              Try Again
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={this.handleGoHome}>
              <Home className="h-4 w-4" />
              Return to Workspace
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }
}
