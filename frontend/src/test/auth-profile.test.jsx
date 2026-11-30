import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SkillSelect } from '../components/SkillSelect.jsx';
import { ToastProvider } from '../components/Toast.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';
import { runWithRefreshLock } from '../features/auth/authHelpers.js';
import { ConsentGateModal } from '../features/auth/ConsentGateModal.jsx';
import { GoogleCompletePage } from '../features/auth/GoogleCompletePage.jsx';
import { RegisterPage } from '../features/auth/RegisterPage.jsx';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import { ContactPage } from '../features/legal/ContactPage.jsx';
import { PrivacyPage } from '../features/legal/PrivacyPage.jsx';
import { TermsPage } from '../features/legal/TermsPage.jsx';
import { PublicProfilePage } from '../features/profile/PublicProfilePage.jsx';
import { SettingsPage } from '../features/settings/SettingsPage.jsx';
import { apiClient } from '../lib/apiClient.js';

afterEach(() => {
  vi.restoreAllMocks();
  window.location.hash = '';
});

function withProviders(ui, { authValue, initialEntries = ['/'] } = {}) {
  const defaultAuth = {
    user: {
      id: '507f1f77bcf86cd799439011',
      name: 'Asha Verma',
      email: 'asha@example.com',
      role: 'user',
      emailVerified: true,
      hasPassword: true,
      googleLinked: false,
      consentRequired: false,
      isComplete: true,
      matchEligible: true,
      missingFields: [],
    },
    policies: { termsVersion: '1.0', privacyVersion: '1.0' },
    loading: false,
    isAuthenticated: true,
    consentRequired: false,
    setSession: vi.fn(),
    refreshSession: vi.fn(),
    reloadUser: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    ...(authValue || {}),
  };

  return render(
    <ToastProvider>
      <AuthContext.Provider value={defaultAuth}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </ToastProvider>
  );
}

describe('Frontend Auth, Legal, Skills, Profile, and Settings (Sections 1, 2, PRV-1, SAF-2)', () => {
  it('AC-PRV-1.3 Terms, Privacy and Contact pages render publicly without login and show DRAFT notice', () => {
    const { unmount } = render(
      <MemoryRouter>
        <TermsPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeInTheDocument();
    expect(screen.getByText(/DRAFT — pending qualified legal review/i)).toBeInTheDocument();
    unmount();

    const p = render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByText(/DRAFT — pending qualified legal review/i)).toBeInTheDocument();
    p.unmount();

    render(
      <MemoryRouter>
        <ContactPage />
      </MemoryRouter>
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Contact and Grievance Redressal' })
    ).toBeInTheDocument();
    expect(screen.getByText(/DRAFT — pending qualified legal review/i)).toBeInTheDocument();
  });

  it('AC-AUTH-1.3 RegisterPage blocks submission without 18+ and policy acceptance', async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(apiClient, 'post');

    withProviders(<RegisterPage />, { authValue: { user: null, isAuthenticated: false } });

    await user.type(screen.getByLabelText('Name'), 'Asha Verma');
    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'a-valid-passphrase-123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText(/Confirm that you are at least 18 years old/i)).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();

    // Google button links to server-side OAuth start route with no client secret
    const googleLink = screen.getByRole('link', { name: 'Continue with Google' });
    expect(googleLink).toHaveAttribute('href', '/api/v1/auth/google/start');
  });

  it('AC-AUTH-2.1 VerifyEmailPage reads #token= and only submits POST after clicking Verify email', async () => {
    const user = userEvent.setup();
    window.location.hash = '#token=valid-token-from-email-123456';
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue({ data: { message: 'Email verified.' } });

    render(
      <MemoryRouter>
        <VerifyEmailPage />
      </MemoryRouter>
    );

    // Must not auto-POST on mount (protects against email link scanners)
    expect(postSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Verify email' }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/verify-email',
        { token: 'valid-token-from-email-123456' },
        { skipAuthHeader: true, skipRefresh: true }
      );
    });
    expect(screen.getByText(/Email verified\./i)).toBeInTheDocument();
  });

  it('AC-AUTH-4.4 coordinates multi-tab refresh using Web Locks API when available', async () => {
    const requestMock = vi.fn(async (_name, cb) => cb());
    const originalLocks = navigator.locks;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: requestMock },
    });

    try {
      const result = await runWithRefreshLock(async () => 'refreshed');
      expect(result).toBe('refreshed');
      expect(requestMock).toHaveBeenCalledWith('axora_auth_refresh', expect.any(Function));
    } finally {
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: originalLocks,
      });
    }
  });

  it('AC-AUTH-7.1 GoogleCompletePage loads pending Google info and requires 18+ and policies before POST /auth/google/complete', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { name: 'Asha Google', email: 'asha.google@gmail.com' },
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        accessToken: 'jwt-new',
        expiresIn: 900,
        user: { id: 'u1', name: 'Asha Google', emailVerified: true, role: 'user' },
      },
    });
    const setSession = vi.fn().mockResolvedValue({ id: 'u1', isComplete: false });

    withProviders(
      <Routes>
        <Route path="/auth/google/complete" element={<GoogleCompletePage />} />
        <Route path="/onboarding" element={<div>Onboarding screen</div>} />
      </Routes>,
      {
        initialEntries: ['/auth/google/complete'],
        authValue: { user: null, isAuthenticated: false, setSession },
      }
    );

    expect(await screen.findByText('Asha Google')).toBeInTheDocument();
    expect(screen.getByText('asha.google@gmail.com')).toBeInTheDocument();

    // Clicking create without checkboxes shows error and makes no POST
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(postSpy).not.toHaveBeenCalled();

    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[0]);
    await user.click(checkboxes[1]);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/google/complete',
        { ageConfirmed: true, termsVersion: '1.0', privacyVersion: '1.0' },
        { csrf: true, skipAuthHeader: true, skipRefresh: true }
      );
    });
    expect(await screen.findByText('Onboarding screen')).toBeInTheDocument();
  });

  it('AC-PRV-1.2 ConsentGateModal submits updated consent and reloads user', async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {} });
    const reloadUser = vi.fn().mockResolvedValue({});

    withProviders(<ConsentGateModal />, {
      authValue: {
        policies: { termsVersion: '2.0', privacyVersion: '1.0' },
        reloadUser,
      },
    });

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Accept and continue' }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/me/consents', {
        termsVersion: '2.0',
        privacyVersion: '1.0',
      });
    });
    expect(reloadUser).toHaveBeenCalledTimes(1);
  });

  it('AC-PRO-2.1 / 2.5 SkillSelect searches skills, adds tags, and lets user request missing skill', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path.includes('q=Zig')) return { data: [] };
      return {
        data: [{ id: 's1', name: 'JavaScript', slug: 'javascript', aliases: ['js'] }],
      };
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { id: 'rep1' } });

    withProviders(<SkillSelect selected={[]} onChange={onChange} max={30} />);

    const input = screen.getByRole('combobox');
    await user.click(input);
    const option = await screen.findByRole('option', { name: /JavaScript/i });
    await user.click(option);
    expect(onChange).toHaveBeenCalledWith([
      { id: 's1', name: 'JavaScript', slug: 'javascript', aliases: ['js'] },
    ]);

    await user.clear(input);
    await user.type(input, 'Zig');
    const requestBtn = await screen.findByRole('button', { name: 'Request this skill' });
    await user.click(requestBtn);
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/reports', {
        targetType: 'skill_request',
        reason: 'other',
        details: 'Requested missing skill: Zig',
      });
    });
  });

  it('AC-PRO-5.1 / AC-SAF-2.3 PublicProfilePage shows Self-declared skills, never email, and explains shared projects keep working on block', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path.endsWith('/reviews?page=1&limit=20')) return { data: [], meta: { total: 0 } };
      return {
        data: {
          id: '507f1f77bcf86cd799439022',
          name: 'Ravi Kumar',
          headline: 'Backend developer',
          bio: 'Node.js and MongoDB.',
          userType: 'developer',
          skills: [{ id: 's1', name: 'Node.js' }],
          interests: ['web'],
          experienceLevel: 'intermediate',
          goals: ['startup'],
          availability: 'available',
          hoursPerWeek: 10,
          links: { github: 'https://github.com/ravi' },
          reputation: { score: null, count: 0 },
        },
      };
    });

    withProviders(
      <Routes>
        <Route path="/users/:userId" element={<PublicProfilePage />} />
      </Routes>,
      { initialEntries: ['/users/507f1f77bcf86cd799439022'] }
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Ravi Kumar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Self-declared skills' })).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Profile actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Block user' }));
    expect(await screen.findByText(/Existing shared projects keep working\./i)).toBeInTheDocument();
  });

  it('AC-AUTH-7.9 / AC-PRO-4.1 SettingsPage guides Google-only user to set a password and renders On/Off visibility switch', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path === '/me/profile') return { data: { isDiscoverable: true } };
      if (path === '/me/blocks') return { data: [] };
      return { data: {} };
    });

    withProviders(<SettingsPage />, {
      authValue: {
        user: {
          id: '507f1f77bcf86cd799439011',
          name: 'Google User',
          email: 'g@gmail.com',
          emailVerified: true,
          hasPassword: false,
          googleLinked: true,
          consentRequired: false,
        },
      },
    });

    expect(
      await screen.findByRole('button', { name: 'Send password setup email' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect Google' })).toBeDisabled();

    const toggle = await screen.findByRole('switch');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toHaveTextContent('On');
  });

  it('AuthProvider initializes cleanly when skipInitialRefresh is true', () => {
    render(
      <AuthProvider skipInitialRefresh>
        <div>Ready</div>
      </AuthProvider>
    );
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });
});
