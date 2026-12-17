import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('Wednesday App', () => {
  it('renders navigation sections and recommended step heading', async () => {
    render(<App />);
    expect(await screen.findByText('Wednesday')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tasks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Backlog/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scheduler/i })).toBeInTheDocument();
  });
});
