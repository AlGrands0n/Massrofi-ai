import { render, screen } from '@testing-library/react';
import { CategoryBreakdown } from './SpendingCharts';

describe('CategoryBreakdown', () => {
  it('lists each category with its rounded share of the total, including the folded remainder', () => {
    render(
      <CategoryBreakdown
        breakdown={{
          items: [
            { categoryId: 'rent', amountMinor: 6000 },
            { categoryId: 'food', amountMinor: 2000 },
          ],
          otherMinor: 1000,
        }}
        currency="USD"
        nameOf={(id) => (id === 'rent' ? 'Rent' : 'Food')}
        otherLabel="Other"
      />,
    );

    expect(screen.getByText('Rent')).toBeInTheDocument();
    expect(screen.getByText('67%')).toBeInTheDocument();
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('22%')).toBeInTheDocument();
    expect(screen.getByText('Other')).toBeInTheDocument();
    expect(screen.getByText('11%')).toBeInTheDocument();
  });

  it('omits the other row when nothing was folded into it', () => {
    render(
      <CategoryBreakdown
        breakdown={{ items: [{ categoryId: 'rent', amountMinor: 500 }], otherMinor: 0 }}
        currency="USD"
        nameOf={() => 'Rent'}
        otherLabel="Other"
      />,
    );

    expect(screen.queryByText('Other')).not.toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});
