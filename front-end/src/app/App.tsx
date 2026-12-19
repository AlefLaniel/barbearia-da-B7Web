import { BrowserRouter } from 'react-router-dom';
import { AppProviders } from './providers';
import { AppRouter } from './router';
import { BarbershopTimeProvider } from './BarbershopTime';

export function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <BarbershopTimeProvider>
          <AppRouter />
        </BarbershopTimeProvider>
      </BrowserRouter>
    </AppProviders>
  );
}
