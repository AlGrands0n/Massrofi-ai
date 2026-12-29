import { render, screen } from '@testing-library/react';
import App from './App';

describe('App shell', () => {
  it('renders the Masroofi title', () => {
    render(<App />);
    expect(screen.getByText(/مصروفي/)).toBeInTheDocument();
  });
});
