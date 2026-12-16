
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';

import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';

import { StrictMode } from 'react';

import {
  MemoryRouter,
  Routes,
  Route,
  useLocation,
} from 'react-router-dom';

import RegistrationPage from '../pages/RegistrationPage';
import LoginPage from '../pages/LoginPage';
import { AuthContext } from '../context/AuthContext';
import { register } from '../services/authService';
import { ApiError } from '../../../shared/api/client';

vi.mock('../services/authService', () => ({
  register: vi.fn(),
}));

const SUCCESS_MESSAGE = 'Account created. Sign in to continue.';
const loginMock = vi.fn();

const REGISTERED_USER = {
  id: 1,
  fullName: 'Test User',
  username: 'testuser',
};

function LocationProbe() {
  const location = useLocation();

  return (
    <>
      <div data-testid="current-path">{location.pathname}</div>
      <div data-testid="registration-success-state">
        {String(location.state?.registrationSuccess === true)}
      </div>
    </>
  );
}

function renderRegistration(path = '/register') {
  return render(
    <StrictMode>
      <AuthContext.Provider value={{ login: loginMock }}>
        <MemoryRouter initialEntries={[path]}>
          <LocationProbe />

          <Routes>
            <Route path="/register" element={<RegistrationPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </StrictMode>
  );
}

function fillValidForm() {
  fireEvent.change(
    screen.getByLabelText(/full name/i),
    {
      target: { value: 'Test User' },
    }
  );

  fireEvent.change(
    screen.getByLabelText(/username/i),
    {
      target: { value: 'testuser' },
    }
  );

  fireEvent.change(
    screen.getByLabelText(/^password/i),
    {
      target: { value: 'Password123' },
    }
  );
}

function submitForm() {
  fireEvent.click(
    screen.getByRole('button', {
      name: /create account/i,
    })
  );
}

function expectRegistrationPage() {
  expect(
    screen.getByTestId('current-path')
  ).toHaveTextContent('/register');
  expect(screen.queryByText(SUCCESS_MESSAGE)).not.toBeInTheDocument();
}

describe('RegistrationPage - CDK-70', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // REG-01: Successful registration
  test('redirects to login and shows the required success toast after registration', async () => {
    register.mockResolvedValueOnce(REGISTERED_USER);

    renderRegistration();
    fillValidForm();
    submitForm();

    await waitFor(() => {
      expect(
        screen.getByTestId('current-path')
      ).toHaveTextContent('/login');
    });

    expect(register).toHaveBeenCalledTimes(1);

    expect(register).toHaveBeenCalledWith({
      fullName: 'Test User',
      username: 'testuser',
      password: 'Password123',
    });

    expect(
      screen.getByRole('heading', {
        name: 'Welcome back!',
      })
    ).toBeInTheDocument();

    expect(screen.getByRole('status')).toHaveTextContent(SUCCESS_MESSAGE);
    await waitFor(() => {
      expect(screen.getByTestId('registration-success-state')).toHaveTextContent('false');
    });
    expect(screen.getByRole('status')).toHaveTextContent(SUCCESS_MESSAGE);
    expect(loginMock).not.toHaveBeenCalled();
  });

  // REG-02: Invalid input
  test('does not redirect or call API when form is invalid', () => {
    renderRegistration();
    submitForm();

    expect(register).not.toHaveBeenCalled();

    expectRegistrationPage();
  });

  // REG-03: Network error
  test('stays on registration page when registration fails', async () => {
    register.mockRejectedValueOnce(
      new Error('Network error')
    );

    renderRegistration();
    fillValidForm();
    submitForm();

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Unable to complete registration'
    );

    expectRegistrationPage();

    expect(
      screen.getByRole('button', {
        name: /create account/i,
      })
    ).toBeEnabled();
  });

  // REG-04: Duplicate username
  test('shows username error and does not redirect on duplicate username', async () => {
    register.mockRejectedValueOnce(
      new ApiError(409, 'USERNAME_TAKEN', {
        message: 'Username already exists.',
      })
    );

    renderRegistration();
    fillValidForm();
    submitForm();

    expect(
      await screen.findByText(
        'This username is already taken.'
      )
    ).toBeInTheDocument();

    expectRegistrationPage();

    expect(
      screen.getByLabelText(/username/i)
    ).toHaveValue('testuser');

    expect(
      screen.getByRole('button', {
        name: /create account/i,
      })
    ).toBeEnabled();
  });

  // REG-05: Server validation error
  test('shows server validation errors without redirecting', async () => {
    register.mockRejectedValueOnce(
      new ApiError(400, 'VALIDATION_ERROR', {
        message: 'Invalid registration information.',
        errors: [
          {
            field: 'username',
            message: 'Invalid username.',
          },
        ],
      })
    );

    renderRegistration();
    fillValidForm();
    submitForm();

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Please check your registration information.'
    );

    expect(
      screen.getByText('Invalid username.')
    ).toBeInTheDocument();

    expectRegistrationPage();

    expect(
      screen.getByRole('button', {
        name: /create account/i,
      })
    ).toBeEnabled();
  });

  // REG-06: Pending registration request
  test('waits for registration to complete before redirecting', async () => {
    let resolveRegistration;

    register.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveRegistration = resolve;
        })
    );

    renderRegistration();
    fillValidForm();
    submitForm();

    expectRegistrationPage();

    const submitButton = screen.getByRole(
      'button',
      {
        name: /creating account/i,
      }
    );

    expect(submitButton).toBeDisabled();

    expect(
      screen.getByLabelText(/full name/i)
    ).toBeDisabled();

    expect(
      screen.getByLabelText(/username/i)
    ).toBeDisabled();

    expect(
      screen.getByLabelText(/^password/i)
    ).toBeDisabled();

    fireEvent.click(submitButton);

    expect(register).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRegistration(REGISTERED_USER);
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('current-path')
      ).toHaveTextContent('/login');
    });

    expect(
      screen.getByRole('heading', {
        name: 'Welcome back!',
      })
    ).toBeInTheDocument();
  });

  test('does not show a registration toast when opening login directly', () => {
    renderRegistration('/login');

    expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
    expect(screen.queryByText(SUCCESS_MESSAGE)).not.toBeInTheDocument();
  });

  test('automatically dismisses the registration toast after five seconds', async () => {
    vi.useFakeTimers();
    register.mockResolvedValueOnce(REGISTERED_USER);

    renderRegistration();
    fillValidForm();
    await act(async () => { submitForm(); });

    expect(screen.getByRole('status')).toHaveTextContent(SUCCESS_MESSAGE);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(screen.getByText(SUCCESS_MESSAGE)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(screen.queryByText(SUCCESS_MESSAGE)).not.toBeInTheDocument();
  });

  test('dismisses the toast manually and does not replay it on a later login visit', async () => {
    register.mockResolvedValueOnce(REGISTERED_USER);

    renderRegistration();
    fillValidForm();
    submitForm();
    expect(await screen.findByText(SUCCESS_MESSAGE)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText(SUCCESS_MESSAGE)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Sign up' }));
    expectRegistrationPage();
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));

    expect(screen.getByRole('heading', { name: 'Welcome back!' })).toBeInTheDocument();
    expect(screen.queryByText(SUCCESS_MESSAGE)).not.toBeInTheDocument();
  });
});
