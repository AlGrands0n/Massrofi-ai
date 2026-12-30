import { fireEvent, render, screen } from '@testing-library/react';
import { CalculatorsPage } from './CalculatorsPage';

describe('CalculatorsPage', () => {
  it('splits a bill and reports how many people pay the larger share', async () => {
    render(<CalculatorsPage />);

    // The first amount field belongs to the percentage calculator, the second to the split calculator.
    const amounts = screen.getAllByPlaceholderText('0.00');
    fireEvent.change(amounts[1], { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('عدد الأشخاص'), { target: { value: '3' } });

    // 10.00 split three ways is 4.00, 3.00 and 3.00: one person pays the larger share.
    expect(await screen.findByText('1 منها بالمبلغ الأكبر')).toBeInTheDocument();
  });
});
