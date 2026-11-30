import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { restoreSession, signIn, signUp, signOut, loadProfile } from '../state/auth.thunks.js';
import { clearFeedback, continueWithoutSession } from '../state/auth.slice.js';

export function useAuth() {
  const dispatch = useDispatch();
  const auth = useSelector((state) => state.auth);
  return {
    ...auth,
    busy: auth.pendingOperation !== null,
    restore: useCallback(() => dispatch(restoreSession()), [dispatch]),
    login: useCallback((input) => dispatch(signIn(input)), [dispatch]),
    register: useCallback((input) => dispatch(signUp(input)), [dispatch]),
    logout: useCallback(() => dispatch(signOut()), [dispatch]),
    refreshProfile: useCallback(() => dispatch(loadProfile()), [dispatch]),
    clearFeedback: useCallback(() => dispatch(clearFeedback()), [dispatch]),
    continueWithoutSession: useCallback(() => dispatch(continueWithoutSession()), [dispatch]),
  };
}
