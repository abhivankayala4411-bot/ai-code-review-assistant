import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ScoreRing from './ScoreRing';

describe('ScoreRing', () => {
  it('renders the score and an accessible label', () => {
    render(<ScoreRing score={82} />);
    expect(screen.getByRole('img', { name: 'Overall score 82 out of 100' })).toBeInTheDocument();
    expect(screen.getByText('82')).toBeInTheDocument();
    expect(screen.getByText('out of 100')).toBeInTheDocument();
  });

  it('clamps out-of-range values', () => {
    render(<ScoreRing score={140} />);
    expect(screen.getByRole('img', { name: 'Overall score 100 out of 100' })).toBeInTheDocument();
  });

  it('falls back to zero for invalid values', () => {
    render(<ScoreRing score={undefined} />);
    expect(screen.getByRole('img', { name: 'Overall score 0 out of 100' })).toBeInTheDocument();
  });
});
