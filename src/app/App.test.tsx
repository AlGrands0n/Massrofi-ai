import { render, screen } from '@testing-library/react';
import App from './App';

describe('App shell', () => {
  it('renders the app name in the shell', () => {
    render(<App />);
    expect(screen.getAllByText(/مصروفي/).length).toBeGreaterThan(0);
  });

  it('shows the five primary navigation tabs', () => {
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'الرئيسية' });
    expect(nav.querySelectorAll('a')).toHaveLength(5);
  });
});
