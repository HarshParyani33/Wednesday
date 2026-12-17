import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { useStepwiseStore } from '../store/useStepwiseStore';

describe('PACE Scheduler Experience', () => {
  beforeEach(() => {
    localStorage.clear();
    useStepwiseStore.setState({ initialized: false, activeSection: 'scheduler', theme: 'dark' });
  });

  it('renders Your Schedule header, planning buckets, and empty states', async () => {
    render(<App />);
    expect(await screen.findByText('Your Schedule')).toBeInTheDocument();
    expect(
      screen.getByText(/Make space for what matters. Plan around your time and energy./i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Estimated focus time')).toBeInTheDocument();
    expect(screen.getByLabelText('Current energy')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Must Do' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Would Like To Do' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'If I Have Energy' })).toBeInTheDocument();
  });

  it('toggles task completion and updates planning controls', async () => {
    render(<App />);
    await screen.findByText('Your Schedule');

    fireEvent.change(screen.getByLabelText('Estimated focus time'), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('Current energy'), { target: { value: 'Low' } });

    const completeBtn = await screen.findByRole('button', {
      name: /Complete Outline 3 key deliverables for today/i,
    });
    fireEvent.click(completeBtn);
    expect(
      await screen.findByRole('button', {
        name: /Reopen Outline 3 key deliverables for today/i,
      }),
    ).toBeInTheDocument();
  });

  it('validates, creates, edits, and cancels reminders with recurrence', async () => {
    render(<App />);
    await screen.findByText('Your Schedule');

    // Empty message validation
    fireEvent.click(screen.getByRole('button', { name: /Schedule Reminder/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Please enter a reminder message/i);

    // Create weekly reminder with explicit date & time
    fireEvent.change(screen.getByLabelText('Reminder message'), {
      target: { value: 'Weekly review check-in' },
    });
    fireEvent.change(screen.getByLabelText('Reminder local date'), {
      target: { value: '2099-12-20' },
    });
    fireEvent.change(screen.getByLabelText('Reminder local time'), {
      target: { value: '18:30' },
    });
    fireEvent.change(screen.getByLabelText('Reminder recurrence'), {
      target: { value: 'weekly' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Schedule Reminder/i }));
    expect(await screen.findByText('Weekly review check-in')).toBeInTheDocument();

    // Edit reminder
    fireEvent.click(screen.getByRole('button', { name: /Edit reminder Weekly review check-in/i }));
    fireEvent.change(screen.getByLabelText('Reminder message'), {
      target: { value: 'Updated weekly review' },
    });
    fireEvent.change(screen.getByLabelText('Reminder recurrence'), {
      target: { value: 'hourly' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Reminder/i }));
    expect(await screen.findByText('Updated weekly review')).toBeInTheDocument();

    // Cancel reminder -> moves to history
    const cancelButtons = screen.getAllByRole('button', { name: /^Cancel$/i });
    fireEvent.click(cancelButtons[cancelButtons.length - 1] as HTMLElement);
    await waitFor(() =>
      expect(screen.getByText(/Completed & Cancelled History \(1\)/i)).toBeInTheDocument(),
    );
  });

  it('renders cleanly in both Carbon dark and Warm Paper light themes', async () => {
    render(<App />);
    await screen.findByText('Your Schedule');
    const root = document.querySelector('[data-low-resource]');
    expect(root?.className).not.toContain('theme-light');

    await useStepwiseStore.getState().setTheme('light');
    await waitFor(() => expect(root?.className).toContain('theme-light'));
  });
});
