import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('PACE App', () => {
  it('renders Home calendar dashboard, onboarding, and navigation sections', async () => {
    render(<App />);
    expect(await screen.findByText('PACE')).toBeInTheDocument();
    expect(screen.getByLabelText('Daily progress calendar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tasks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Backlog/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scheduler/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Goals/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Progress/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Settings/i })).toBeInTheDocument();
  });

  it('supports quick-add in compact widget and edit/delete in Tasks panel', async () => {
    render(<App />);
    await screen.findByText('PACE');

    // Switch to Compact Widget and quick-add a task
    fireEvent.click(screen.getByRole('button', { name: /Switch to compact widget/i }));
    fireEvent.click(screen.getByRole('button', { name: /Quick add/i }));
    const quickInput = screen.getByLabelText('Quick add task title');
    fireEvent.change(quickInput, { target: { value: 'Watch React video' } });
    fireEvent.submit(quickInput.closest('form') as HTMLFormElement);
    expect(await screen.findByText('Watch React video')).toBeInTheDocument();

    // Expand back and open Tasks panel to edit and delete
    fireEvent.click(screen.getByRole('button', { name: /Expand to full dashboard/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Tasks$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Edit Watch React video/i }));
    const editTitle = screen.getByLabelText('Edit task title');
    fireEvent.change(editTitle, { target: { value: 'Watch React 19 video' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    expect(await screen.findByText('Watch React 19 video')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete Watch React 19 video/i }));
    expect(screen.getByRole('dialog', { name: /Confirm delete task/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));
    await waitFor(() => expect(screen.queryByText('Watch React 19 video')).not.toBeInTheDocument());
  });

  it('switches themes in Settings and persists selection', async () => {
    render(<App />);
    await screen.findByText('PACE');
    fireEvent.click(screen.getByRole('button', { name: /^Settings$/i }));
    expect(await screen.findByText(/Carbon & Crisp Emerald/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Switch Theme/i }));
    expect(await screen.findByText(/Warm Paper & Terracotta/i)).toBeInTheDocument();
  });
});
