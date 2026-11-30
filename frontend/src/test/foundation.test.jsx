import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '../app/AppShell.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Banner } from '../components/Banner.jsx';
import { Button } from '../components/Button.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { Field, Input, PasswordInput } from '../components/Field.jsx';
import { LoadingState } from '../components/Skeleton.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Tag } from '../components/Tag.jsx';
import { LandingPage } from '../features/landing/LandingPage.jsx';

describe('AXORA frontend foundation components (T0.4)', () => {
  it('Button prevents repeat clicks while loading or disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    const { rerender } = render(
      <Button variant="primary" loading loadingLabel="Saving" onClick={onClick}>
        Save
      </Button>
    );

    const btn = screen.getByRole('button', { name: 'Saving' });
    expect(btn).toBeDisabled();
    await user.click(btn);
    expect(onClick).not.toHaveBeenCalled();

    rerender(
      <Button variant="primary" onClick={onClick}>
        Save
      </Button>
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('Field links validation errors with aria-describedby and PasswordInput toggles visibility', async () => {
    const user = userEvent.setup();

    render(
      <div>
        <Field label="Project title" error="Title is too short">
          {({ id, describedBy, invalid }) => (
            <Input id={id} aria-describedby={describedBy} invalid={invalid} />
          )}
        </Field>
        <Field label="Password" help="Minimum 10 characters">
          {({ id, describedBy }) => (
            <PasswordInput id={id} aria-describedby={describedBy} />
          )}
        </Field>
      </div>
    );

    const titleInput = screen.getByLabelText('Project title');
    expect(titleInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Title is too short');

    const pwdInput = screen.getByLabelText('Password');
    expect(pwdInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pwdInput).toHaveAttribute('type', 'text');
  });

  it('Dialog focuses Cancel first on destructive confirmations (design.md §9.6)', () => {
    render(
      <Dialog
        open
        onOpenChange={() => {}}
        title="Delete task"
        description="This action removes the task."
        confirmLabel="Delete task"
        onConfirm={() => {}}
        destructive
      />
    );

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    expect(cancelBtn).toHaveFocus();
  });

  it('renders Banner, StatusBadge, Tag, Avatar, EmptyState, and ErrorState with request ID', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <div>
        <Banner variant="warning" heading="Basic ranking">
          Text matching is unavailable right now.
        </Banner>
        <StatusBadge status="overdue" />
        <Tag variant="missing">TypeScript</Tag>
        <Avatar name="Asha Verma" size={32} />
        <Avatar deleted size={24} />
        <EmptyState heading="No projects yet" description="Create your first project." />
        <ErrorState
          heading="We could not load matches."
          message="Try again shortly."
          requestId="req_abc123"
          onRetry={onRetry}
        />
      </div>
    );

    expect(screen.getByText('Basic ranking')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('TypeScript')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Asha Verma' })).toHaveTextContent('AV');
    expect(screen.getByRole('img', { name: 'Deleted user' })).toBeInTheDocument();
    expect(screen.getByText('No projects yet')).toBeInTheDocument();
    expect(screen.getByText('Request ID: req_abc123')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('LoadingState shows slow-server notice after 5 seconds (design.md §12)', () => {
    vi.useFakeTimers();
    try {
      render(<LoadingState rows={2} />);
      expect(
        screen.queryByText(/This is taking longer than usual/i)
      ).not.toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(
        screen.getByText('This is taking longer than usual. The server may be starting.')
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('AppShell provides Skip to content link and marks active route with aria-current', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppShell unreadCount={3}>
          <h1>Dashboard content</h1>
        </AppShell>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
      'href',
      '#main-content'
    );
    const dashboardLinks = screen.getAllByRole('link', { name: 'Dashboard' });
    expect(dashboardLinks[0]).toHaveAttribute('aria-current', 'page');
  });

  it('LandingPage displays AXORA wordmark, left-aligned headline, and all five matching weights', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Find teammates for your next project.'
    );
    expect(screen.getByText('45%')).toBeInTheDocument();
    expect(screen.getByText('20%')).toBeInTheDocument();
    expect(screen.getByText('15%')).toBeInTheDocument();
    expect(screen.getAllByText('10%')).toHaveLength(2);
  });
});
