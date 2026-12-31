import { render, screen } from '@testing-library/react';
import { db } from '../database/db';
import App from './App';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('App', () => {
  it('opens on the overview, which asks for an account when none exists', async () => {
    render(<App />);

    expect(await screen.findByText('أضف حساباً لتبدأ بتتبع أموالك.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'نظرة عامة' })).toBeInTheDocument();
  });
});
