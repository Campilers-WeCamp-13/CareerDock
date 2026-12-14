import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PasswordInput from '../components/PasswordInput';

describe('PasswordInput', () => {
  it('hides password by default', () => {
    render(<PasswordInput id="password" />);

    const input = document.getElementById('password');

    expect(input.type).toBe('password');
  });

  it('shows password when clicking show button', () => {
    render(<PasswordInput id="password" />);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show password',
      })
    );

    const input = document.getElementById('password');

    expect(input.type).toBe('text');
  });

  it('hides password again when clicking hide button', () => {
    render(<PasswordInput id="password" />);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show password',
      })
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Hide password',
      })
    );

    const input = document.getElementById('password');

    expect(input.type).toBe('password');
  });

  it('preserves password value when toggling visibility', () => {
    render(
      <PasswordInput
        id="password"
        defaultValue="CareerDock123"
      />
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show password',
      })
    );

    const input = document.getElementById('password');

    expect(input.value).toBe('CareerDock123');
  });

  it('does not submit the form when toggling visibility', () => {
    const handleSubmit = vi.fn(event => {
      event.preventDefault();
    });

    render(
      <form onSubmit={handleSubmit}>
        <PasswordInput />
      </form>
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show password',
      })
    );

    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('disables input and toggle button when disabled', () => {
    render(
      <PasswordInput
        id="password"
        disabled
      />
    );

    const input = document.getElementById('password');

    const button = screen.getByRole('button', {
      name: 'Show password',
    });

    expect(input.disabled).toBe(true);
    expect(button.disabled).toBe(true);
  });

  it('forwards accessibility attributes to input', () => {
    render(
      <PasswordInput
        id="password"
        aria-required="true"
        aria-invalid="true"
        aria-describedby="password-error"
      />
    );

    const input = document.getElementById('password');

    expect(input.getAttribute('aria-required')).toBe('true');
    expect(input.getAttribute('aria-invalid')).toBe('true');

    expect(input.getAttribute('aria-describedby'))
      .toBe('password-error');
  });
});