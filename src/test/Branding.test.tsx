import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { PaceLogo } from '../components/PaceLogo';
import { useStepwiseStore } from '../store/useStepwiseStore';

describe('PACE Branding Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    useStepwiseStore.setState({
      initialized: true,
      activeSection: 'home',
      widgetCompact: false,
      theme: 'dark',
    });
  });

  it('selects dark and light SVG logos based on active theme', () => {
    const { rerender } = render(<PaceLogo variant="full" />);
    const darkImg = screen.getByRole('img', { name: /PACE — Progress at your own pace/i });
    expect(darkImg).toHaveAttribute('src', '/branding/pace-logo-dark.svg');
    expect(darkImg).toHaveClass('object-contain');

    useStepwiseStore.setState({ theme: 'light' });
    rerender(<PaceLogo variant="full" />);
    const lightImg = screen.getByRole('img', { name: /PACE — Progress at your own pace/i });
    expect(lightImg).toHaveAttribute('src', '/branding/pace-logo-light.svg');
    expect(lightImg).toHaveClass('object-contain');
  });

  it('renders full logo in sidebar and compact symbol in floating widget', async () => {
    render(<App />);
    const sidebarLogo = await screen.findByRole('img', {
      name: /PACE — Progress at your own pace/i,
    });
    expect(sidebarLogo).toHaveAttribute('src', '/branding/pace-logo-dark.svg');

    useStepwiseStore.setState({ widgetCompact: true });
    const widget = await screen.findByLabelText('PACE Compact Widget');
    const symbolImg = widget.querySelector('img');
    expect(symbolImg).not.toBeNull();
    expect(symbolImg).toHaveAttribute('src', '/branding/pace-symbol.svg');
  });
});
