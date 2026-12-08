import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { authApi } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ status: 'checking' });
  const generation = useRef(0);
  const pendingCheck = useRef(null);

  function nextOperation() {
    pendingCheck.current?.abort();
    pendingCheck.current = null;
    generation.current += 1;
    return generation.current;
  }

  function commit(version, state) {
    if (generation.current === version) setSession(state);
  }

  function applyProtectedError(error, version) {
    if (error.code === 'PASSWORD_CHANGE_REQUIRED') {
      if (generation.current === version) {
        setSession((state) =>
          state.user
            ? { ...state, user: { ...state.user, mustChangePassword: true } }
            : { status: 'unavailable', error },
        );
      }
      return;
    }
    if (error.status === 401 && error.code !== 'INVALID_CREDENTIALS') {
      commit(version, { status: 'guest' });
    } else if (error.code === 'ACCOUNT_DISABLED') {
      commit(version, { status: 'guest', notice: error.message });
    }
  }

  async function loadSession() {
    const version = nextOperation();
    const controller = new AbortController();
    pendingCheck.current = controller;
    setSession({ status: 'checking' });
    try {
      const user = await authApi.me(controller.signal);
      commit(version, { status: 'authenticated', user });
    } catch (error) {
      if (error.name === 'AbortError' || generation.current !== version) return;
      if (error.status === 401) {
        commit(version, { status: 'guest' });
      } else if (error.code === 'ACCOUNT_DISABLED') {
        applyProtectedError(error, version);
      } else {
        commit(version, { status: 'unavailable', error });
      }
    } finally {
      if (pendingCheck.current === controller) pendingCheck.current = null;
    }
  }

  useEffect(() => {
    void loadSession();
    return () => {
      pendingCheck.current?.abort();
      generation.current += 1;
    };
  }, []);

  async function login(credentials) {
    const version = nextOperation();
    const user = await authApi.login(credentials);
    commit(version, { status: 'authenticated', user });
  }

  async function logout() {
    const version = nextOperation();
    try {
      await authApi.logout();
      commit(version, { status: 'guest' });
    } catch (error) {
      applyProtectedError(error, version);
      throw error;
    }
  }

  async function changePassword(values) {
    const version = nextOperation();
    try {
      await authApi.changePassword(values);
    } catch (error) {
      applyProtectedError(error, version);
      throw error;
    }
    if (generation.current === version) await loadSession();
  }

  async function updateProfile(values) {
    const version = generation.current;
    try {
      const user = await authApi.updateProfile(values);
      setSession((current) =>
        generation.current === version &&
        current.status === 'authenticated' &&
        String(current.user.id) === String(user.id)
          ? { ...current, user }
          : current,
      );
      return user;
    } catch (error) {
      applyProtectedError(error, version);
      throw error;
    }
  }

  return (
    <AuthContext.Provider
      value={{ ...session, retry: loadSession, login, logout, changePassword, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export function SessionStatus() {
  const { status, error, retry } = useAuth();
  if (status === 'unavailable') {
    return (
      <main id="main-content" className="account-page" tabIndex="-1">
        <h1>Не вдалося перевірити сесію</h1>
        <p role="alert">{error.message}</p>
        <button type="button" onClick={retry}>
          Перевірити ще раз
        </button>
      </main>
    );
  }
  return (
    <main id="main-content" className="account-page" tabIndex="-1">
      <p role="status">Перевіряємо сесію…</p>
    </main>
  );
}
