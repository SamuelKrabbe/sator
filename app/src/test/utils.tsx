/* eslint-disable react-refresh/only-export-components */
import { render, type RenderOptions, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { Provider } from '@/components/ui/provider'
import { Toaster } from '@/components/ui/toaster'

const TestProvider = ({ children }: { children: React.ReactNode }) => (
    <Provider>
        <Toaster />
        {children}
    </Provider>
)

const renderWithProvider = (ui: React.ReactElement, options?: RenderOptions) =>
    render(ui, { wrapper: TestProvider, ...options })

export { screen, fireEvent, waitFor, act }
export { renderWithProvider as render }
